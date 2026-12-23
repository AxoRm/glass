const { connect, silenceDurationMs } = require('../common/ai/providers/realtime');

const bytesPerChunk = 4800;
const chunkDurationMs = 100;
const silence = Buffer.alloc(bytesPerChunk).toString('base64');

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
    constructor(update, fail) {
        this.update = update;
        this.fail = fail;
        this.queues = { mic: [], system: [] };
        this.controller = new AbortController();
        this.text = '';
        this.responseId = null;
        this.silenceTicks = 0;
    }

    async start(options) {
        this.connection = await connect({
            ...options,
            signal: this.controller.signal,
            callbacks: { onmessage: event => this.handle(event), onerror: this.fail },
        });
        if (this.controller.signal.aborted) return this.connection.close();
        this.timer = setInterval(() => this.tick(), chunkDurationMs);
        this.heartbeat = setInterval(() => this.connection.keepAlive(), 20000);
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
        return this.connection?.setNoiseFilter(value);
    }

    tick() {
        const audio = mix(this.queues.mic.shift(), this.queues.system.shift());
        if (audio) {
            this.silenceTicks = Math.ceil(silenceDurationMs / chunkDurationMs) + 1;
            this.connection.sendRealtimeInput(audio.toString('base64'));
        } else if (this.silenceTicks > 0) {
            this.silenceTicks--;
            this.connection.sendRealtimeInput(silence);
        }
    }

    handle(event) {
        if (this.controller.signal.aborted) return;
        if (event.type === 'response.created') {
            this.responseId = event.response.id;
            this.text = '';
        }
        if (!this.responseId || (event.response_id || event.response?.id) !== this.responseId) return;
        if (event.type === 'response.output_text.delta') {
            this.text += event.delta;
            if (this.text.trim() && !'[SKIP]'.startsWith(this.text.trim())) {
                this.update({ text: this.text, id: this.responseId, done: false });
            }
        }
        if (event.type === 'response.output_text.done') this.text = event.text || this.text;
        if (event.type === 'response.done') {
            if (event.response.status === 'failed') {
                this.fail(new Error('OpenAI could not answer. Check your account limits and try again.'));
                return;
            }
            const text = this.text.trim();
            if (text && text !== '[SKIP]') this.update({ text, id: this.responseId, done: true });
            this.responseId = null;
        }
    }

    close() {
        clearInterval(this.timer);
        clearInterval(this.heartbeat);
        this.controller.abort();
        this.connection?.close();
        this.queues = { mic: [], system: [] };
    }
}

module.exports = { RealtimeSession, mix };
