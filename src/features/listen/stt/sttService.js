const { createSTT } = require('../../common/ai/factory');
const modelStateService = require('../../common/services/modelStateService');
const settings = require('../../settings/settingsService');

class SttService {
    setCallbacks(callbacks) {
        this.callbacks = callbacks;
    }

    async initializeSttSessions(language, source) {
        const run = { streams: {}, controller: new AbortController() };
        this.current = run;
        const info = await modelStateService.getCurrentModelInfo('stt');
        const proxy = await settings.getAiProxyUrl();
        if (run !== this.current) return;
        if (!info?.apiKey) throw new Error('Choose a speech model.');
        run.provider = info.provider;
        const inputs = source === 'both' ? ['mic', 'system'] : [source];
        const onerror = () => {
            if (this.current === run) this.callbacks.onError(new Error('Speech connection lost. Reconnect to continue.'));
        };
        await Promise.all(
            inputs.map(async input => {
                const speaker = input === 'mic' ? 'Me' : 'Them';
                const stream = { speaker, text: '' };
                run.streams[input] = stream;
                const session = await createSTT(info.provider, {
                    ...info,
                    language,
                    proxy,
                    signal: run.controller.signal,
                    usePortkey: info.provider === 'openai-glass',
                    sessionType: input === 'mic' ? 'my' : 'their',
                    callbacks: {
                        onerror,
                        onclose: onerror,
                        onmessage: event => {
                            if (this.current === run) this.handleText(run.provider, stream, event);
                        },
                    },
                });
                if (this.current !== run) await session.close();
                else stream.session = session;
            })
        );
        if (this.current !== run) return;
        run.timer = setInterval(() => {
            for (const stream of Object.values(run.streams)) stream.session.keepAlive?.();
        }, 20000);
    }

    handleText(provider, stream, event) {
        let final = false;
        if (provider === 'gemini') {
            stream.text += event.serverContent?.inputTranscription?.text || '';
            final = Boolean(event.serverContent?.turnComplete);
            if (!final) {
                clearTimeout(stream.timer);
                stream.timer = setTimeout(() => this.emitText(stream, true), 1300);
            }
        } else if (provider === 'deepgram') {
            stream.text = event.channel?.alternatives?.[0]?.transcript || '';
            final = event.is_final;
        } else if (provider === 'whisper') {
            stream.text = event.text || '';
            final = true;
        } else if (event.type === 'conversation.item.input_audio_transcription.delta') {
            stream.text += event.delta || '';
        } else if (event.type === 'conversation.item.input_audio_transcription.completed') {
            stream.text = event.transcript || stream.text;
            final = true;
        } else if (event.type === 'conversation.item.input_audio_transcription.failed' || event.type === 'error') {
            return this.callbacks.onError(new Error('Transcription failed. Check your speech model.'));
        } else return;
        this.emitText(stream, final);
    }

    emitText(stream, final) {
        const text = stream.text.trim();
        const speaker = stream.speaker;
        if (final) {
            clearTimeout(stream.timer);
            stream.text = '';
        }
        if (!text || /^(<noise>|[[(](BLANK_AUDIO|INAUDIBLE|MUSIC|SOUND|NOISE)[\])])$/i.test(text)) return;
        if (final) this.callbacks.onTranscriptionComplete(speaker, text);
        const win = require('../../../window/windowManager').windowPool?.get('listen');
        if (win && !win.isDestroyed()) {
            win.webContents.send('stt-update', { speaker, text, isPartial: !final, isFinal: final, timestamp: Date.now() });
        }
    }

    send(input, data) {
        const { provider, streams } = this.current;
        let payload = data;
        if (provider === 'gemini') payload = { audio: { data, mimeType: 'audio/pcm;rate=24000' } };
        if (provider === 'deepgram') payload = Buffer.from(data, 'base64');
        return streams[input].session.sendRealtimeInput(payload);
    }

    async closeSessions() {
        const run = this.current;
        this.current = null;
        if (!run) return;
        clearInterval(run.timer);
        run.controller.abort();
        await Promise.allSettled(
            Object.values(run.streams).map(async stream => {
                clearTimeout(stream.timer);
                await stream.session?.close();
            })
        );
    }
}

module.exports = SttService;
