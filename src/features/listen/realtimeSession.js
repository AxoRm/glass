const { connect, silenceDurationMs, supportsScreen, sessionConfig, guideTool } = require('../common/ai/providers/realtime');
const { QuestionQueue } = require('./questionQueue');
const { guideInstructions } = require('./liveGuide');
const { searchWeb, realtimeSearchModel } = require('../common/ai/webSearch');

const bytesPerChunk = 4800;
const chunkDurationMs = 100;
const silence = Buffer.alloc(bytesPerChunk).toString('base64');
const questionPauseMs = 1200;
const semanticTimeoutMs = 8000;

function visibleText(text, questionsOnly) {
    if (questionsOnly) {
        const answer = text.match(/^\s*\[ANSWER\]\s*/i);
        if (!answer) return '';
        text = text.slice(answer[0].length);
    }
    const value = text.trim().toUpperCase();
    return '[SKIP]'.startsWith(value) || value.startsWith('[SKIP]') ? '' : text;
}

function mix(mic, system) {
    if (!mic || !system) return mic || system;
    const mixed = Buffer.alloc(bytesPerChunk);
    for (let i = 0; i < bytesPerChunk; i += 2) {
        const sample = (mic.readInt16LE(i) + system.readInt16LE(i)) * 0.72;
        mixed.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(sample))), i);
    }
    return mixed;
}

class RealtimeSession {
    constructor(update, fail, notice = fail, working = () => {}) {
        this.update = update;
        this.fail = fail;
        this.notice = notice;
        this.working = working;
        this.queues = { mic: [], system: [] };
        this.controller = new AbortController();
        this.text = '';
        this.responseId = null;
        this.silenceTicks = 0;
        this.pauseMs = silenceDurationMs;
    }

    async start(options, Socket) {
        this.local = options.local;
        this.guide = options.guide;
        this.model = options.model;
        this.questionsOnly = options.questionsOnly ?? !options.instructions;
        if (this.local && this.questionsOnly) this.pauseMs = questionPauseMs;
        this.vision = options.local ? !!options.vision : supportsScreen(options.model);
        if (!this.local && this.vision && !this.guide) {
            this.searchConfig = { apiKey: options.apiKey, aiProxyUrl: options.proxy, provider: 'openai',
                model: realtimeSearchModel, reasoningEffort: 'low', maxTokens: 2048 };
            this.setSearch(options.search === true);
        }
        if (this.guide && !this.vision) throw new Error('Choose a model that can read images.');
        if (!this.guide && (this.local || this.vision)) {
            this.questions = new QuestionQueue(async (turn, image) => {
                const showProgress = image || !this.questionsOnly;
                if (showProgress) this.working(image ? 'Reading screenshot…' : 'Preparing answer…');
                try {
                    if (this.local) await this.answerLocal(turn, image, options);
                    else await this.answerCloud(turn, image);
                } finally {
                    if (showProgress) this.working('');
                }
            }, this.notice);
        }
        if (this.local) {
            if (this.guide && options.screenOnly) return;
            const { WhisperProvider } = require('../common/ai/providers/whisper');
            this.connection = await new WhisperProvider().createSTT({
                model: options.speechModel,
                language: options.language,
                silenceDurationMs: this.pauseMs,
                joinLongTurns: this.questionsOnly,
                callbacks: {
                    onspeech: id => this.guide ? this.guide.speech() : this.questions.begin(id),
                    onmessage: ({ id, text }) => (this.guide || this.questions).commit(id, text),
                    onerror: this.fail,
                },
            });
        } else {
            this.connection = await connect({
                ...options,
                manualResponses: this.vision,
                signal: this.controller.signal,
                callbacks: { onmessage: event => this.handle(event), onerror: this.fail },
            }, Socket);
        }
        if (this.controller.signal.aborted) return this.connection.close();
        this.timer = setInterval(() => this.tick(), chunkDurationMs);
        if (!this.local) this.heartbeat = setInterval(() => this.connection.keepAlive(), 20000);
    }

    setSearch(enabled) {
        this.search = !!this.searchConfig && enabled === true;
        if (!this.search) {
            this.lookup?.abort();
            if (this.pending) this.pending.search = false;
        }
        return this.search;
    }

    async answerCloud(turn, image) {
        const answer = await new Promise((resolve, reject) => {
            this.pending = { resolve, reject, search: this.search, timer: setTimeout(() => {
                this.fail(new Error('Timed out waiting for the Realtime answer. Start a new session.'));
            }, 120000) };
            this.connection.requestAnswer(turn.id, image, turn !== this.questions.latest, this.search);
        });
        if (!answer?.query || !this.search || this.controller.signal.aborted) return;
        const lookup = this.lookup = new AbortController();
        this.working('Searching the web…');
        try {
            const result = await searchWeb({ ...this.searchConfig, signal: lookup.signal }, [
                { role: 'system', content: 'Answer in the language of the question. Use two or three concise sentences with sources.' },
                { role: 'user', content: answer.query },
            ]);
            if (!lookup.signal.aborted) this.update({ ...result, id: turn.id, done: true, ...(image && { screen: true }) });
        } catch (error) {
            if (!lookup.signal.aborted) throw error;
        } finally {
            this.lookup = null;
            this.working('');
        }
    }

    async guideStep(request) {
        this.controller.signal.throwIfAborted();
        if (!this.guide || !this.vision) throw new Error('Start Live guide first.');
        if (!this.local) {
            return new Promise((resolve, reject) => {
                this.pending = { resolve, reject, timer: setTimeout(() => {
                    this.fail(new Error('Live guide timed out. Start a new session.'));
                }, 90000) };
                this.connection.requestGuide({ ...request, instructions: guideInstructions + '\nCall show_step exactly once with the result.' });
            });
        }
        const { answer } = require('../common/ai/providers/device');
        const signal = AbortSignal.any([this.controller.signal, AbortSignal.timeout(120000)]);
        const messages = [
            { role: 'system', content: guideInstructions },
            { role: 'user', content: [
                { type: 'text', text: request.context },
                { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + request.image } },
            ] },
        ];
        let text = '';
        for await (const part of answer({ model: this.model, signal, temperature: 0.1, maxTokens: 700 }, messages)) {
            signal.throwIfAborted();
            text += part;
        }
        return text;
    }

    finishCloud(error, result = this.text) {
        if (!this.pending) return;
        clearTimeout(this.pending.timer);
        if (error) this.pending.reject(error);
        else this.pending.resolve(result);
        this.pending = null;
    }

    async answerLocal(turn, image, options) {
        const { answer } = require('../common/ai/providers/device');
        const question = turn.text || 'Explain the screenshot.';
        const content = [{ type: 'text', text: this.questionsOnly ? 'Transcript: ' + question : question }];
        if (image) content.push({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + image } });
        const messages = [
            { role: 'system', content: sessionConfig(options).instructions },
            ...(this.history || []),
            { role: 'user', content },
        ];
        let text = '';
        const signal = AbortSignal.any([this.controller.signal, AbortSignal.timeout(180000)]);
        for await (const piece of answer({ model: options.model, signal, maxTokens: 1024 }, messages)) {
            signal.throwIfAborted();
            text += piece;
            this.publish(text, false);
        }
        signal.throwIfAborted();
        if (!text.trim()) throw new Error('No text returned. Try a faster model or a shorter instruction.');
        this.publish(text.trim(), true);
        if (!image && visibleText(text, this.questionsOnly)) {
            this.history = [{ role: 'user', content: content[0].text.slice(-800) }, { role: 'assistant', content: text.slice(0, 1200) }];
        }
    }

    publish(text, done) {
        text = visibleText(text, this.questionsOnly);
        if (!text) return;
        const turn = this.questions?.current;
        if (!done && turn?.refining) return;
        if (turn && !turn.writing) {
            turn.writing = true;
            this.working('');
        }
        this.update({ text, id: turn?.id || this.responseId, done, ...(turn?.withImage && { screen: true }) });
    }

    push(source, data) {
        if (this.controller.signal.aborted) return;
        const frame = Buffer.from(data, 'base64');
        if (frame.length !== bytesPerChunk) return;
        const queue = this.queues[source];
        if (queue.length >= 5) queue.shift();
        queue.push(frame);
    }

    clearInput(channel) {
        this.queues[channel].length = 0;
    }

    setNoiseFilter(value) {
        return this.connection?.setNoiseFilter?.(value);
    }

    tick() {
        const audio = mix(this.queues.mic.shift(), this.queues.system.shift());
        if (audio) {
            this.silenceTicks = Math.ceil(this.pauseMs / chunkDurationMs) + 1;
            this.connection.sendRealtimeInput(audio.toString('base64'));
        } else if (this.silenceTicks > 0) {
            this.silenceTicks--;
            this.connection.sendRealtimeInput(silence);
        }
    }

    handle(event) {
        if (this.controller.signal.aborted) return;
        if (event.type === 'input_audio_buffer.speech_started') {
            if (this.questionsOnly) {
                this.pauseMs = semanticTimeoutMs;
                this.silenceTicks = Math.ceil(this.pauseMs / chunkDurationMs) + 1;
            }
            return this.guide ? this.guide.speech() : this.questions?.begin(event.item_id);
        }
        if (event.type === 'input_audio_buffer.committed' || event.type === 'input_audio_buffer.speech_stopped') {
            this.pauseMs = silenceDurationMs;
            this.silenceTicks = 0;
            if (event.type === 'input_audio_buffer.committed') (this.guide || this.questions)?.commit(event.item_id);
            return;
        }
        if (event.type === 'response.rejected') return this.finishCloud(new Error('OpenAI could not answer this question. Try again.'));
        if (event.type === 'response.created') {
            this.responseId = event.response.id;
            this.text = '';
            this.guideArguments = '';
        }
        if (!this.responseId || (event.response_id || event.response?.id) !== this.responseId) return;
        if (this.guide && event.type === 'response.function_call_arguments.done' && event.name === guideTool.name) {
            this.guideArguments = event.arguments;
        }
        if (this.guide && event.type === 'response.output_item.done' && event.item?.type === 'function_call' && event.item.name === guideTool.name) {
            this.guideArguments = event.item.arguments;
        }
        if (event.type === 'response.output_text.delta') {
            this.text += event.delta;
            if (!this.guide) this.publish(this.text, false);
        }
        if (event.type === 'response.output_text.done') this.text = event.text || this.text;
        if (event.type === 'response.done') {
            if (this.guide) {
                if (event.response.status && event.response.status !== 'completed') {
                    this.responseId = null;
                    return this.finishCloud(new Error('Live guide could not finish this step. Resume to try again.'));
                }
                const output = event.response.output || [];
                const call = output.find(item => item.type === 'function_call' && item.name === guideTool.name);
                this.text = call?.arguments || this.guideArguments || this.text || output.flatMap(item => item.content || []).map(part => part.text || '').join('');
                this.guideArguments = '';
            }
            if (event.response.status === 'failed') {
                const error = new Error('OpenAI could not answer. Check your account limits and try again.');
                this.responseId = null;
                if (this.pending) this.finishCloud(error);
                else this.fail(error);
                return;
            }
            if (!this.guide && this.pending?.search) {
                const call = event.response.output?.find(item => item.type === 'function_call' && item.name === 'search_web');
                if (call) {
                    this.responseId = null;
                    let query;
                    try { query = JSON.parse(call.arguments).query; } catch {}
                    if (event.response.status !== 'completed' || typeof query !== 'string' || !query.trim() || query.length > 600) {
                        return this.finishCloud(new Error('Could not read the search question. Ask again.'));
                    }
                    return this.finishCloud(null, { query: query.trim() });
                }
            }
            if (!this.guide) this.publish(this.text.trim(), true);
            this.responseId = null;
            this.finishCloud();
        }
    }

    close() {
        this.setSearch(false);
        this.searchConfig = null;
        clearInterval(this.timer);
        clearInterval(this.heartbeat);
        this.questions?.close();
        this.finishCloud();
        this.history = null;
        this.controller.abort();
        this.connection?.close();
        this.queues = { mic: [], system: [] };
    }
}

module.exports = { RealtimeSession, mix };
