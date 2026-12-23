const SttService = require('./stt/sttService');
const SummaryService = require('./summary/summaryService');
const { RealtimeSession } = require('./realtimeSession');
const { noiseFilter } = require('../common/ai/providers/realtime');
const { realtimeLevels, resolveEffort } = require('../common/ai/reasoning');
const { startSystemAudio } = require('./systemAudio');
const sessionRepository = require('../common/repositories/session');
const sttRepository = require('./stt/repositories');
const providerSettings = require('../common/repositories/providerSettings');
const modelState = require('../common/services/modelStateService');
const settings = require('../settings/settingsService');
const internalBridge = require('../../bridge/internalBridge');
const askService = require('../ask/askService');

const pool = () => require('../../window/windowManager').windowPool;
const silence = Buffer.alloc(4800).toString('base64');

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
            reasoningEffort: preferences.realtimeEffort || 'low',
            noiseReduction: noiseFilter(preferences.realtimeNoiseReduction),
            mode: preferences.listenMode || (realtime.length ? 'realtime' : 'transcript'),
            source: preferences.audioSource || 'both',
            language: preferences.audioLanguage || 'en',
        };
    }

    async start({ mode, model, presetId, source, language, reasoningEffort, noiseReduction }) {
        if (this.active || this.closing) return;
        const run = { mode, source, id: require('node:crypto').randomUUID(), seen: new Set(), muted: { mic: false, system: false } };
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
                reasoningEffort = resolveEffort(realtimeLevels(model), reasoningEffort ?? options.reasoningEffort, 'low');
                noiseReduction = noiseFilter(noiseReduction ?? options.noiseReduction);
                await run.realtime.start({ model, apiKey: key.api_key, instructions, proxy, reasoningEffort, noiseReduction });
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
                ...(mode === 'realtime' ? { realtimeModel: model, realtimeNoiseReduction: noiseReduction } : {}),
                ...(mode === 'realtime' && reasoningEffort ? { realtimeEffort: reasoningEffort } : {}),
            });
            if (this.active !== run) return;
            if (source !== 'mic' && process.platform !== 'win32') {
                run.monitor = startSystemAudio(data => {
                    this.receive('system', { data, id: run.id });
                }, fail);
            }
            run.timeout = setTimeout(() => fail(new Error('Audio did not start. Check the selected devices and permissions.')), 15000);
            this.sendToRenderer('change-listen-capture-state', { status: 'start', source, id: run.id, muted: run.muted });
        } catch (error) {
            fail(error);
        }
    }

    async setNoiseFilter(value) {
        const run = this.active;
        if (!run?.realtime || !(await run.realtime.setNoiseFilter(value)) || this.active !== run) {
            return { success: false };
        }
        const saved = await settings.saveSettings({ realtimeNoiseReduction: value });
        return { success: true, saved: saved.success };
    }

    toggleInput(channel) {
        const run = this.active;
        if (!run || !Object.hasOwn(run.muted, channel) || (run.source !== 'both' && run.source !== channel)) return;
        run.muted[channel] = !run.muted[channel];
        run.realtime?.clearInput(channel);
        if (channel === 'system') run.monitor?.clearPending();
        this.sendToRenderer('listen:muted', run.muted);
        internalBridge.emit('listen:mute', run.muted);
    }

    async receive(channel, { data, id }) {
        const run = this.active;
        if (!run || run.id !== id || (run.source !== 'both' && run.source !== channel)) return;
        if (typeof data !== 'string' || data.length !== 6400) return;
        try {
            if (run.realtime) {
                if (!run.muted[channel]) run.realtime.push(channel, data);
            } else await this.sttService.send(channel, run.muted[channel] ? silence : data);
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
        run.monitor?.stop();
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
