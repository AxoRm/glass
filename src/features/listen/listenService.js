const SttService = require('./stt/sttService');
const SummaryService = require('./summary/summaryService');
const { RealtimeSession } = require('./realtimeSession');
const { startSystemAudio } = require('./systemAudio');
const sessionRepository = require('../common/repositories/session');
const sttRepository = require('./stt/repositories');
const providerSettings = require('../common/repositories/providerSettings');
const modelState = require('../common/services/modelStateService');
const settings = require('../settings/settingsService');
const internalBridge = require('../../bridge/internalBridge');
const askService = require('../ask/askService');

const pool = () => require('../../window/windowManager').windowPool;

class ListenService {
    constructor() {
        this.sttService = new SttService();
        this.summaryService = new SummaryService();
        this.active = null;
        this.completed = false;
        this.sttService.setCallbacks({
            onTranscriptionComplete: (speaker, text) => this.recordTurn(speaker, text),
            onStatusUpdate: () => {},
            onError: error => this.fail(this.active, error),
        });
    }

    sendToRenderer(channel, data) {
        const win = pool()?.get('listen');
        if (win && !win.isDestroyed()) win.webContents.send(channel, data);
    }

    setHeader(state) {
        const header = pool()?.get('header');
        if (header && !header.isDestroyed()) header.webContents.send('listen:changeSessionResult', { success: true, state });
        internalBridge.emit('listen:active', state === 'inSession', this.active?.source);
    }

    async handleListenRequest(action) {
        if (this.active) return this.closeSession();
        if (this.closing) await this.closing;
        const show = action === 'Listen' && !pool().get('listen')?.isVisible();
        internalBridge.emit('window:requestVisibility', { name: 'listen', visible: show });
        this.completed = false;
        this.setHeader(show ? 'configuring' : 'beforeSession');
        if (show) this.sendToRenderer('listen:state', { phase: 'setup' });
    }

    async getOptions() {
        const [models, preferences, presets, key] = await Promise.all([
            modelState.getSelectedModels(),
            settings.getSettings(),
            settings.getPresets(),
            providerSettings.getByProvider('openai'),
        ]);
        const realtime = key?.api_key ? modelState.getProviderConfig().openai.realtimeModels : [];
        return {
            realtime,
            connected: Boolean(key?.api_key),
            stt: models.stt,
            presets: presets.map(({ id, title }) => ({ id, title })),
            presetId: preferences.audioPresetId ?? '',
            model: preferences.realtimeModel,
            mode: preferences.listenMode || (realtime.length ? 'realtime' : 'transcript'),
            source: preferences.audioSource || 'both',
            language: preferences.audioLanguage || 'en',
        };
    }

    async start({ mode, model, presetId, source, language }) {
        if (this.active || this.closing) return;
        const run = { mode, source, id: require('node:crypto').randomUUID(), seen: new Set() };
        this.active = run;
        this.completed = false;
        this.sendToRenderer('listen:state', { phase: 'connecting' });
        this.setHeader('inSession');
        const fail = err => this.fail(run, err);
        try {
            const options = await this.getOptions();
            if (this.active !== run) return;
            if (!['both', 'mic', 'system'].includes(source)) throw new Error('Choose an audio source.');
            if (!['en', 'ru', 'es', 'fr', 'de', 'ja', 'ko', 'zh', 'pt'].includes(language)) language = 'en';
            if (presetId && !options.presets.some(item => item.id === presetId)) throw new Error('Choose an available instruction.');
            if (mode === 'realtime') {
                if (!options.realtime.some(item => item.id === model)) throw new Error('Choose a Realtime model in the list.');
                const [key, presets, proxy] = await Promise.all([
                    providerSettings.getByProvider('openai'),
                    settings.getPresets(),
                    settings.getAiProxyUrl(),
                ]);
                if (this.active !== run) return;
                const instructions = presets.find(p => p.id === presetId)?.prompt;
                if (presetId && !instructions) throw new Error('Could not load the audio instruction.');
                run.realtime = new RealtimeSession(answer => {
                    if (this.active === run) this.sendToRenderer('listen:answer', answer);
                }, fail);
                await run.realtime.start({ model, apiKey: key.api_key, instructions, proxy });
            } else if (mode === 'transcript' && options.stt) {
                run.sessionId = await sessionRepository.getOrCreateActive('listen');
                if (this.active !== run) {
                    await sessionRepository.end(run.sessionId);
                    return;
                }
                this.summaryService.resetConversationHistory();
                this.summaryService.setSessionId(run.sessionId);
                await this.sttService.initializeSttSessions(language, source);
            } else {
                throw new Error('Choose a speech model in Settings.');
            }
            if (this.active !== run) return;
            await settings.saveSettings({
                listenMode: mode,
                audioPresetId: presetId,
                audioSource: source,
                audioLanguage: language,
                ...(mode === 'realtime' ? { realtimeModel: model } : {}),
            });
            if (this.active !== run) return;
            if (source !== 'mic' && process.platform !== 'win32') {
                run.stopMonitor = startSystemAudio(data => {
                    this.receive('system', { data, id: run.id });
                }, fail);
            }
            run.timeout = setTimeout(() => fail(new Error('Audio did not start. Check the selected devices and permissions.')), 15000);
            this.sendToRenderer('change-listen-capture-state', { status: 'start', source, id: run.id, muted: Boolean(run.muted) });
        } catch (error) {
            fail(error);
        }
    }

    toggleMic() {
        const run = this.active;
        if (!run || run.source === 'system') return;
        run.muted = !run.muted;
        if (run.muted && run.realtime) run.realtime.queues.mic.length = 0;
        this.sendToRenderer('listen:muted', run.muted);
        internalBridge.emit('listen:mute', run.muted);
    }

    async receive(channel, { data, id }) {
        const run = this.active;
        if (!run || run.id !== id || (run.source !== 'both' && run.source !== channel)) return;
        if (typeof data !== 'string' || data.length !== 6400) return;
        try {
            if (channel === 'mic' && run.muted) data = Buffer.alloc(4800).toString('base64');
            if (run.realtime) {
                if (channel !== 'mic' || !run.muted || run.source === 'mic') run.realtime.push(channel, data);
            } else await this.sttService.send(channel, data);
            if (run !== this.active || run.seen.has(channel)) return;
            run.seen.add(channel);
            if (run.seen.size === (run.source === 'both' ? 2 : 1)) {
                clearTimeout(run.timeout);
                this.sendToRenderer('listen:state', { phase: 'active' });
            }
        } catch (error) {
            this.fail(run, error);
        }
    }

    async recordTurn(speaker, text) {
        const run = this.active;
        if (!run?.sessionId || !text?.trim()) return;
        if (speaker === 'Me') askService.setVoiceDraft(speaker, text);
        this.summaryService.addConversationTurn(speaker, text);
        try {
            await sessionRepository.touch(run.sessionId);
            await sttRepository.addTranscript({ sessionId: run.sessionId, speaker, text: text.trim() });
        } catch {
            if (this.active === run) this.sendToRenderer('listen:notice', 'Could not save this transcript.');
        }
    }

    captureFailed(id, message) {
        if (id === this.active?.id) this.fail(this.active, new Error(message));
    }

    fail(run, error) {
        if (run && this.active === run) this.closeSession(error.message || 'Audio connection failed.');
    }

    isSessionActive() {
        return Boolean(this.active);
    }

    closeSession(error = '') {
        const run = this.active;
        if (!run) return this.closing || Promise.resolve();
        this.active = null;
        clearTimeout(run.timeout);
        run.realtime?.close();
        run.stopMonitor?.();
        this.sendToRenderer('change-listen-capture-state', { status: 'stop', id: run.id });
        this.closing = this.finish(run, error).finally(() => {
            this.closing = null;
        });
        return this.closing;
    }

    async finish(run, error) {
        try {
            if (run.mode === 'transcript') {
                await this.sttService.closeSessions();
                this.summaryService.setSessionId(null);
                this.summaryService.resetConversationHistory();
                if (run.sessionId) await sessionRepository.end(run.sessionId);
            }
        } catch {
            error ||= 'Audio stopped. Could not finish saving the transcript.';
        }
        this.completed = !error;
        this.setHeader(error ? 'configuring' : 'afterSession');
        this.sendToRenderer('listen:state', { phase: error ? 'setup' : 'stopped', error });
    }

    getConversationHistory() {
        return this.summaryService.getConversationHistory();
    }
}

module.exports = new ListenService();
