const SttService = require('./stt/sttService');
const SummaryService = require('./summary/summaryService');
const { RealtimeSession } = require('./realtimeSession');
const { LiveGuide, ignorePanels } = require('./liveGuide');
const { noiseFilter, supportsScreen } = require('../common/ai/providers/realtime');
const device = require('../settings/deviceSettings');
const screenCapture = require('../common/services/screenCapture');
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
        const win = await require('../../window/windowManager').ensureFeatureWindow('listen');
        if (!win) {
            this.setHeader('beforeSession');
            return;
        }
        const show = action === 'Listen' && !win.isVisible();
        const finished = this.completed;
        this.completed = false;
        internalBridge.emit('window:requestVisibility', { name: 'listen', visible: show });
        this.setHeader(show ? 'configuring' : 'beforeSession');
        if (show || finished) this.sendToRenderer('listen:state', { phase: 'setup' });
    }

    async getOptions() {
        const local = device.enabled();
        const [models, preferences, presets, key] = await Promise.all([
            modelState.getSelectedModels(),
            settings.getSettings(),
            settings.getPresets(),
            local ? null : providerSettings.getByProvider('openai'),
        ]);
        const realtime = local ? device.models() : key?.api_key
            ? modelState.getProviderConfig().openai.realtimeModels.map(m => ({ ...m, vision: supportsScreen(m.id) })) : [];
        const displays = screenCapture.displays();
        return {
            realtime,
            local, displays, primaryId: screenCapture.primaryId(), displayId: displays.find(d => d.id === preferences.audioDisplayId)?.id || '',
            connected: Boolean(key?.api_key),
            stt: models.stt,
            presets: presets.map(({ id, title }) => ({ id, title })),
            presetId: preferences.audioPresetId ?? '',
            model: local ? preferences.deviceRealtimeModel || models.llm : preferences.realtimeModel,
            reasoningEffort: preferences.realtimeEffort || 'low',
            noiseReduction: noiseFilter(preferences.realtimeNoiseReduction),
            mode: local ? preferences.deviceListenMode || 'realtime' : preferences.listenMode || (realtime.length ? 'realtime' : 'transcript'),
            source: preferences.audioSource || 'both',
            language: local ? preferences.deviceLanguage || 'auto' : preferences.audioLanguage || 'en',
        };
    }

    async start({ mode, model, presetId, source, language, reasoningEffort, noiseReduction, displayId, local, goal, search }) {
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
            if (Boolean(local) !== options.local) throw new Error('Model source changed. Check Listen settings and try again.');
            run.displayId = displayId || '';
            if (run.displayId && !options.displays.some(d => d.id === run.displayId)) throw new Error('Choose an available display.');
            const guide = mode === 'guide';
            const screenOnly = guide && source === 'none';
            if (!screenOnly && !['both', 'mic', 'system'].includes(source)) throw new Error('Choose an audio source.');
            if (!(local && language === 'auto') && !['en', 'ru', 'es', 'fr', 'de', 'ja', 'ko', 'zh', 'pt'].includes(language)) language = 'en';
            if (presetId && !options.presets.some(item => item.id === presetId)) throw new Error('Choose an available instruction.');
            if (mode === 'realtime' || guide) {
                const choice = options.realtime.find(item => item.id === model);
                if (!choice) throw new Error('Choose a Realtime model in the list.');
                if (local && !screenOnly && !options.stt) throw new Error('Choose Whisper in Settings → Local.');
                if (guide) {
                    if (!choice.vision) throw new Error('Choose a model that can read images.');
                    const display = options.displays.find(item => item.id === (displayId || options.primaryId));
                    const win = pool().get('listen');
                    if (!display || !win?.isVisible()) throw new Error('Open Listen and choose an available screen.');
                    const { app, powerMonitor, screen } = require('electron');
                    const GuideOverlay = require('../../window/guideOverlay');
                    const overlay = new GuideOverlay();
                    run.guide = new LiveGuide({
                        goal, display, language: app.getLocale(), overlay,
                        capture: async id => {
                            const bounds = screen.getAllDisplays().find(item => String(item.id) === id)?.bounds;
                            if (!bounds) throw new Error('Display disconnected. Choose another display.');
                            const panels = [...pool().values()].filter(w => !w.isDestroyed() && w.isVisible());
                            const regions = [...panels.map(w => w.getBounds()), ...overlay.regions];
                            const frame = await screenCapture.captureScreen(id, true);
                            ignorePanels(frame.sample, bounds, regions);
                            return frame;
                        },
                        ask: request => run.realtime.guideStep(request),
                        show: state => {
                            if (this.active === run) this.sendToRenderer('listen:guide', state);
                        },
                    });
                    const stop = () => { if (this.active === run) this.closeSession(); };
                    const changed = (_event, target) => { if (String(target.id) === display.id) stop(); };
                    const hide = () => {
                        if (this.active !== run || run.guide.paused) return;
                        run.resumeGuide = true;
                        run.guide.pause();
                    };
                    const show = () => {
                        if (this.active !== run || !run.resumeGuide || !win.isVisible()) return;
                        run.resumeGuide = false;
                        run.guide.start();
                    };
                    run.startGuide = () => {
                        run.resumeGuide = true;
                        show();
                    };
                    const events = [
                        [win, 'hide', hide], [win, 'show', show], [win, 'closed', stop], [win.webContents, 'render-process-gone', stop],
                        [win.webContents, 'did-start-loading', stop], [powerMonitor, 'lock-screen', stop],
                        [powerMonitor, 'suspend', stop], [screen, 'display-removed', changed],
                        [screen, 'display-metrics-changed', changed],
                    ];
                    for (const [emitter, event, fn] of events) emitter.on(event, fn);
                    run.detachGuide = () => {
                        for (const [emitter, event, fn] of events) emitter.removeListener(event, fn);
                    };
                }
                const [key, presets, proxy] = await Promise.all([
                    local ? null : providerSettings.getByProvider('openai'),
                    settings.getPresets(),
                    local ? null : settings.getAiProxyUrl(),
                ]);
                if (this.active !== run) return;
                const instructions = presets.find(p => p.id === presetId)?.prompt;
                if (presetId && !instructions) throw new Error('Could not load the audio instruction.');
                run.realtime = new RealtimeSession(answer => {
                    if (this.active === run) this.sendToRenderer('listen:answer', answer);
                }, fail, error => {
                    if (this.active === run) this.sendToRenderer('listen:notice', error.message);
                }, message => {
                    if (this.active === run) this.sendToRenderer('listen:working', message);
                });
                reasoningEffort = resolveEffort(realtimeLevels(model), reasoningEffort ?? options.reasoningEffort, 'low');
                noiseReduction = noiseFilter(noiseReduction ?? options.noiseReduction);
                await run.realtime.start({ model, apiKey: key?.api_key, instructions, proxy, reasoningEffort, noiseReduction,
                    search: !guide && !local && search === true,
                    guide: run.guide, screenOnly, questionsOnly: guide || !presetId || presetId === 'live-answers',
                    local, language, vision: choice.vision, speechModel: options.stt });
                if (this.active !== run) return;
                if (run.guide) {
                    internalBridge.emit('reregister-shortcuts');
                } else if (run.realtime.vision) {
                    run.onHide = () => this.discardScreen(run);
                    run.realtime.questions.onBegin = ({ id, at }) => {
                        if (this.active === run && run.photo) {
                            run.photo.next = { id, at };
                            if (run.photo.base64) this.showScreen(run.photo);
                        }
                    };
                    pool().get('listen')?.on('hide', run.onHide);
                    internalBridge.emit('reregister-shortcuts');
                }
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
            if (!guide) await settings.saveSettings({
                [local ? 'deviceListenMode' : 'listenMode']: mode,
                audioPresetId: presetId,
                audioSource: source,
                [local ? 'deviceLanguage' : 'audioLanguage']: language,
                ...(mode === 'realtime' && run.realtime.vision ? { audioDisplayId: run.displayId } : {}),
                ...(mode === 'realtime' && local ? { deviceRealtimeModel: model } : {}),
                ...(mode === 'realtime' && !local ? { realtimeModel: model, realtimeNoiseReduction: noiseReduction } : {}),
                ...(mode === 'realtime' && !local && reasoningEffort ? { realtimeEffort: reasoningEffort } : {}),
            });
            if (this.active !== run) return;
            if (screenOnly) {
                this.sendToRenderer('listen:state', { phase: 'active' });
                run.startGuide();
                return;
            }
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

    discardScreen(run) {
        if (this.active !== run) return;
        clearTimeout(run.photo?.timer);
        run.photo = null;
        run.realtime.questions.discardScreens();
        this.sendToRenderer('listen:screen', null);
    }

    showScreen({ id, at, late, base64, display, next }) {
        this.sendToRenderer('listen:screen', { id, late, at, display, next, url: 'data:image/jpeg;base64,' + base64 });
    }

    async screen(action = 'capture', id, questionId) {
        const run = this.active;
        const visible = () => this.active === run && pool().get('listen')?.isVisible();
        if (run?.guide && visible()) {
            if (run.source !== 'none' && run.seen.size !== (run.source === 'both' ? 2 : 1)) return;
            if (action === 'capture') run.guide.check();
            if (action === 'pause') run.guide.pause();
            if (action === 'resume') run.guide.start();
            if (action === 'dismiss') run.guide.dismiss();
            return;
        }
        if (!run?.realtime?.vision || !visible() || run.seen.size !== (run.source === 'both' ? 2 : 1)) return;
        const queue = run.realtime.questions;
        if (action === 'retarget' && id && run.photo?.id === id && run.photo.base64 && questionId && run.photo.next?.id === questionId) {
            try {
                Object.assign(run.photo, queue.reserve(questionId), { next: null });
                this.showScreen(run.photo);
            } catch (error) {
                this.sendToRenderer('listen:notice', error.message);
            }
            return;
        }
        if (action === 'send' || action === 'cancel') {
            if (!id || id !== run.photo?.id || !run.photo.base64) return;
            clearTimeout(run.photo.timer);
            queue.release(action === 'send' ? run.photo.base64 : null);
            run.photo = null;
            this.sendToRenderer('listen:screen', null);
            return;
        }
        if (action !== 'capture' || run.photo) return;
        let photo;
        try {
            const anchor = queue.reserve();
            photo = run.photo = { ...anchor, id: require('node:crypto').randomUUID() };
            photo.timer = setTimeout(() => {
                if (this.active !== run || run.photo !== photo) return;
                this.discardScreen(run);
                this.sendToRenderer('listen:notice', 'Screenshot expired. Attach a new one to try again.');
            }, 30000);
            const { base64, displayId } = await screenCapture.captureScreen(run.displayId);
            if (photo !== run.photo || !visible()) return;
            photo.base64 = base64;
            photo.display = screenCapture.displays().find(d => d.id === displayId)?.name || 'Screen';
            this.showScreen(photo);
        } catch (error) {
            if (photo && photo !== run.photo || !visible()) return;
            if (photo) this.discardScreen(run);
            this.sendToRenderer('listen:notice', error.message);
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
                run.startGuide?.();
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
        run.detachGuide?.();
        run.guide?.close();
        clearTimeout(run.timeout);
        if (run.onHide) pool().get('listen')?.removeListener('hide', run.onHide);
        clearTimeout(run.photo?.timer);
        run.photo = null;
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
