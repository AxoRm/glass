const { EventEmitter } = require('node:events');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { randomUUID } = require('node:crypto');

function to16k(frame) {
    const samples = Math.floor(frame.length / 6);
    const out = Buffer.alloc(samples * 4);
    for (let i = 0; i < samples; i++) {
        const a = frame.readInt16LE(i * 6);
        const b = frame.readInt16LE(i * 6 + 2);
        const c = frame.readInt16LE(i * 6 + 4);
        out.writeInt16LE(Math.round((a * 2 + b) / 3), i * 4);
        out.writeInt16LE(Math.round((b + c * 2) / 3), i * 4 + 2);
    }
    return out;
}

function speech(frame) {
    let energy = 0;
    for (let i = 0; i < frame.length; i += 2) energy += frame.readInt16LE(i) ** 2;
    return energy > frame.length / 2 * 180 ** 2;
}

class WhisperSTTSession extends EventEmitter {
    constructor(model, service, config = {}) {
        super();
        this.model = model;
        this.service = service;
        this.language = config.language || 'auto';
        this.controller = new AbortController();
        this.preRoll = [];
        this.frames = [];
        this.work = Promise.resolve();
        this.pending = 0;
        this.mutedTicks = 0;
        this.silenceTicks = Math.ceil((config.silenceDurationMs || 600) / 100);
        this.joinLongTurns = !!config.joinLongTurns;
    }

    async initialize() {
        await this.service.ensureModelAvailable(this.model, false);
        this.exec = await this.service.getWhisperPath();
        this.weights = await this.service.getModelPath(this.model);
    }

    sendRealtimeInput(input) {
        if (this.controller.signal.aborted) return;
        const frame = Buffer.isBuffer(input) ? input : Buffer.from(input, 'base64');
        if (frame.length !== 4800) return;
        const voiced = speech(frame);
        if (!voiced && !this.frames.length && !this.continuation) {
            this.preRoll.push(frame);
            if (this.preRoll.length > 2) this.preRoll.shift();
            return;
        }
        if (!this.frames.length && !this.continuation) {
            this.turn = randomUUID();
            this.emit('speech', this.turn);
            this.frames = this.preRoll;
            this.preRoll = [];
        }
        this.frames.push(frame);
        this.mutedTicks = voiced ? 0 : this.mutedTicks + 1;
        if (this.mutedTicks >= this.silenceTicks) this.flush();
        else if (this.frames.length >= 240) this.flush(this.joinLongTurns);
    }

    async transcribe(pcm, id) {
        const file = await this.service.saveAudioToTemp(pcm, id);
        try {
            const { stdout } = await promisify(execFile)(this.exec, [
                '-m', this.weights, '-f', file, '-nt', '-np', '-l', this.language, '-t', '4',
            ], { windowsHide: true, signal: this.controller.signal, timeout: 90000 });
            return stdout.trim().replace(/^\s*[[\(](BLANK_AUDIO|INAUDIBLE|MUSIC|SOUND|NOISE)[\]\)]\s*$/i, '');
        } finally { await this.service.cleanupTempFile(file); }
    }

    flush(continuation = false) {
        if (!this.frames.length || this.controller.signal.aborted) return this.work;
        const id = this.turn;
        const pcm = this.mutedTicks >= this.frames.length ? null : to16k(Buffer.concat(this.frames));
        this.frames = [];
        this.continuation = continuation;
        if (!continuation) this.mutedTicks = 0;
        if (this.pending >= 3) {
            this.emit('error', new Error('Whisper is falling behind. Select a smaller speech model.'));
            return this.work;
        }
        this.pending++;
        this.work = this.work.then(async () => {
            if (this.controller.signal.aborted) return;
            const text = pcm ? await this.transcribe(pcm, id) : '';
            if (this.controller.signal.aborted) return;
            const phrase = [this.partial?.id === id && this.partial.text, text].filter(Boolean).join(' ');
            this.partial = continuation ? { id, text: phrase.slice(-4000) } : null;
            if (!continuation) this.emit('transcription', { id, text: phrase });
        }).catch(error => {
            if (!this.controller.signal.aborted) this.emit('error', error);
        }).finally(() => { this.pending--; });
        return this.work;
    }

    async close() {
        this.controller.abort();
        this.frames = this.preRoll = [];
        this.removeAllListeners();
        await this.work;
    }
}

class WhisperProvider {
    static async validateApiKey() { return { success: true }; }

    async createSTT(config) {
        const session = new WhisperSTTSession(config.model, require('../../services/whisperService'), config);
        const { onmessage, onerror, onspeech } = config.callbacks || {};
        if (onmessage) session.on('transcription', onmessage);
        if (onerror) session.on('error', onerror);
        if (onspeech) session.on('speech', onspeech);
        await session.initialize();
        return session;
    }
}

module.exports = { WhisperProvider, WhisperSTTSession, to16k, speech };
