import { html, svg, css, LitElement } from '../assets/lit-core-2.7.4.min.js';
import { connectOllama } from '../app/connectOllama.js';
import { labels, textLevels, resolveEffort } from '../../features/common/ai/reasoning.js';
import '../GlassSelect.js';
import './ColorPicker.js';

const api = window.api.settingsView;
const panels = ['Models', 'Local', 'Providers', 'Controls'];
const layers = { background: 'Background', text: 'Text', controls: 'Buttons & fields', icons: 'Icons' };
const performanceModes = [
    { id: 'balanced', name: 'Balanced', description: 'Open panels as needed and keep them ready.' },
    { id: 'memory', name: 'Save memory', description: 'Unload empty panels 3 seconds after closing.' },
    { id: 'fast', name: 'Fast switching', description: 'Load all panels at startup to open them faster.' },
];

export class SettingsView extends LitElement {
    static properties = {
        clickThrough: {state:true}, pointerMatch: {state:true}, tab: {}, data: {}, busy: {}, notice: {}, error: {}, progress: {}, removing: {}, voice: {},
        systemIcons: {}, systemIconsLoading: {}, systemIconsError: {}, whisper: { state:true }, display: { state:true },
    };

    static styles = css`
        :host {display:block; font:13px/1.45 'Segoe UI',system-ui,sans-serif; color:var(--text); }
        * {box-sizing:border-box;cursor:var(--glass-pointer, default)}
        section {height:100vh; display:flex; flex-direction:column; padding:16px; gap:14px;
            background:var(--surface); border:1px solid var(--edge); border-radius:17px}
        header,nav,footer,.row {display:flex; align-items:center; justify-content:space-between; gap:8px}
        header {font-size:18px;font-weight:600; padding-left:3px; --glass-grip:1; -webkit-app-region:var(--glass-drag-region, drag); user-select:none}
        button,input {font:inherit; border:1px solid var(--settings-edge); background:var(--field); color:var(--field-ink,inherit);
            padding:7px 10px; min-height:34px; min-width:0; border-radius:9px}
        button {cursor:var(--glass-pointer, default); font-weight:550; flex-shrink:0}
        input::placeholder {color:var(--field-ink,var(--placeholder))}
        .row glass-select,.row input:not([type=checkbox]) {flex:1; width:0}
        button:hover {background:var(--field-hover)}
        button.close {--glass-grip:0; -webkit-app-region:no-drag; padding:0 10px; font-size:19px; line-height:1; border:none; background:color-mix(in srgb,light-dark(#e9eff1,#292d39) var(--controls-strength),transparent)}
        :focus-visible {outline:2px solid var(--focus); outline-offset:1px}
        :disabled {opacity:.55;cursor:var(--glass-pointer, default)}
        input,.full {width:100%}
        nav {padding:4px; background:var(--well); border-radius:12px;gap:3px;flex-wrap:wrap}
        nav button {flex:1 1 max-content; border:none; color:color-mix(in srgb,light-dark(#465865,#bdc4d2) var(--text-strength),transparent); background:none; padding-inline:5px}
        .local .row {flex-wrap:wrap; margin-bottom:10px}
        .local .check {margin:0; font-size:15px}
        .local button {max-width:100%; overflow-wrap:anywhere}
        .local label {grid-template-columns:minmax(0,1fr);margin-bottom:10px}
        .local glass-select,.models glass-select {margin-bottom:10px; --label-weight:550}
        .local .links {display:flex;gap:6px;flex-wrap:wrap}
        .local .links button {flex:auto}
        .local .ready {color:var(--accent-text)}
        .local .divider {margin:15px 0 10px;padding-top:12px;border-top:1px solid var(--divider)}
        .local .comment {margin:0 0 12px}
        .local code {overflow-wrap:anywhere}
        nav button[aria-pressed=true],.primary {color:var(--on-accent); background:var(--accent-fill)}
        nav button[aria-pressed=true]:hover,.primary:hover {background:var(--accent-hover)}
        main {min-height:0; flex:1; overflow:auto; padding:3px; scrollbar-width:thin}
        label {display:grid; gap:6px; margin:0 0 15px; font-weight:550}
        label input {font-weight:400}
        glass-select {--select-chevron:color-mix(in srgb,var(--base-text) var(--icons-strength),transparent)}
        .models glass-select {--field-gap:4px}
        .models .row {flex-wrap:wrap}
        .models p {margin-bottom:0}
        .empty-models {padding-bottom:18px; border-bottom:1px solid var(--divider); margin-bottom:16px}
        .empty-models h2 {margin-bottom:4px}
        .empty-models p {margin:0 0 12px}
        p {color:var(--muted); margin:8px 0 12px; line-height:1.55}
        .muted {font-size:12px; color:var(--muted)}
        footer {border-top:1px solid var(--divider); padding-top:12px;flex-wrap:wrap}
        .quiet {background:transparent; color:var(--accent-text); border:none}
        .danger, [role=alert] {color:var(--danger)}
        [role=status] {color:var(--accent-text)}
        aside {max-height:58px; overflow:auto; overflow-wrap:anywhere; padding:0 3px}
        details {border-bottom:1px solid var(--divider); padding:9px 0}
        summary {cursor:var(--glass-pointer, default); padding:6px 0; font-weight:600}
        summary span {font-weight:400; float:right; color:var(--accent-text)}
        details .row {margin:8px 0}
        .check {display:flex; align-items:center; gap:10px}
        [type=checkbox] {width:17px; min-height:17px; margin:0; accent-color:var(--accent)}
        kbd {font:12px system-ui; color:var(--muted)}
        .keys .check {margin:0; font-weight:400; gap:8px; flex-wrap:wrap}
        .keys .check kbd {margin-left:auto}
        .keys .option-help {display:grid; grid-template-columns:17px minmax(0,1fr); gap:3px 8px; align-items:center; margin:0 0 4px; font-weight:400}
        .option-help .muted {grid-column:2}
        .keys {margin-bottom:20px;display:grid;gap:8px}
        .appearance {container-type:inline-size;margin:0 0 15px; padding:0 0 11px; border-bottom:1px solid var(--divider);
            color:var(--base-text);background:var(--base-surface)}
        .appearance h2 {margin:0}
        .themes {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9em),1fr));gap:8px;margin:8px 0 11px}
        .themes label {display:flex;align-items:center;gap:8px;padding:9px 11px;margin:0;
            border:1px solid var(--base-edge);border-radius:10px;background:var(--base-field)}
        .themes label:hover,.restore:hover:not(:disabled) {background:var(--base-hover)}
        .themes label:has(:checked) {background:var(--base-selected);color:var(--base-selected-text);border-color:var(--selected-border)}
        .themes label:has(:focus-visible) {outline:2px solid var(--focus);outline-offset:1px}
        .themes input {width:16px;height:16px;flex:none;margin:0 0 0 auto;min-height:0;padding:0;outline:none;accent-color:var(--accent)}
        .themes svg {flex:none}
        .restore {padding:3px 7px;min-height:28px;border:none;background:transparent;color:var(--accent);font-size:12px}
        .sliders {display:grid;align-items:center;grid-template-columns:max-content minmax(60px,1fr) 5ch;column-gap:12px;
            font-variant-numeric:tabular-nums}
        .slider {display:grid;grid-template-columns:subgrid;grid-column:1/-1;align-items:center}
        .sliders label {margin:0;font-weight:400;line-height:1.35}
        .sliders output {text-align:right;color:var(--accent);font-weight:600}
        .sliders input {margin:0;padding:0;height:32px;min-height:0;border:0;background:none;accent-color:var(--accent)}
        @container (max-width:18em) {
            .sliders {grid-template-columns:minmax(0,1fr) auto;row-gap:0;margin-top:8px}
            .slider input {grid-column:1/-1;grid-row:2}
            .slider output {grid-column:2;grid-row:1}
        }
        .tray,.performance {border-top:1px solid var(--divider); padding-top:16px; margin-top:18px}
        .performance .row {flex-wrap:wrap; margin-bottom:10px}
        .performance h2 {margin:0}
        .count {font-size:12px; color:var(--muted); font-variant-numeric:tabular-nums}
        .modes {display:grid; gap:5px}
        .modes label {grid-template-columns:16px minmax(0,1fr); gap:1px 10px; align-items:start;
            border:1px solid transparent; border-radius:10px; padding:8px 10px; cursor:var(--glass-pointer, default); margin:0}
        .modes label:hover {background:var(--hover)}
        .modes label:has(:checked) {background:var(--selected); border-color:var(--selected-border); color:var(--selected-text)}
        .modes input {grid-row:1/3; margin:calc(.725em - 8px) 0 0; width:16px; height:16px; accent-color:var(--accent);
            padding:0; cursor:var(--glass-pointer, default); min-height:0}
        .modes .muted {font-weight:400; font-size:.94em}
        .modes label:has(:checked) .muted {color:var(--muted)}
        .modes label:has(:focus-visible) {outline:2px solid var(--focus); outline-offset:1px}
        .modes input:focus-visible {outline:none}
        .performance p {margin:10px 0 0}
        .tray button {max-width:100%; overflow-wrap:anywhere}
        h2 {font-size:14px; margin:0 0 12px}
        .tray .row {justify-content:flex-start; flex-wrap:wrap}
        .tray img {width:40px;height:40px;object-fit:contain;flex-shrink:0;
            background:var(--well); padding:6px; border:1px solid var(--settings-edge);border-radius:9px}
        .tray form {margin-bottom:15px}
        .tray form label {margin-bottom:6px}
        .tray form .row input {flex:1 1 9em}
        .keys .row {flex-wrap:wrap}
        .proxy {flex-wrap:wrap}
        .proxy input {flex:1 1 9em!important}
        .tray p {margin:8px 0 14px}
        .system-icons {border:0; padding:0}
        .system-icons summary {color:var(--accent-text); font-weight:550}
        .icon-grid {display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,7em),1fr));
            gap:8px; margin:8px 0 12px; font-size:12px}
        .icon-grid button {display:flex; flex-direction:column; align-items:center; gap:5px;
            min-width:0; padding:8px 3px; font:inherit}
        .icon-grid button[aria-pressed=true] {position:relative; border-color:var(--accent-fill); background:var(--selected); color:var(--selected-text)}
        .icon-grid button[aria-pressed=true]::after {content:""; position:absolute; top:7px; right:10px;
            width:5px; height:10px; border:solid currentColor; border-width:0 2px 2px 0; transform:rotate(45deg)}
        .icon-grid img {width:28px; height:28px; padding:0; border:0; border-radius:0; background:transparent}
        button.close {color:color-mix(in srgb,var(--base-text) var(--icons-strength),transparent)}
        .tray img {opacity:var(--icons-strength)}
        [type=checkbox]:enabled,.modes input:enabled {opacity:var(--controls-strength)}
        @media (max-height:420px) {
            section {padding:10px;gap:8px;overflow:auto;scrollbar-width:thin}
            section > * {flex:none}
            main {overflow:visible}
            nav {display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
            nav button {overflow-wrap:anywhere}
            .row {flex-wrap:wrap}
        }
    `;

    constructor() {
        super();
        this.tab = '';
        this.reload = () => this.load();
        this.restoreDisplay = async () => { this.display = await api.getDisplay(); };
        this.openControls = () => {
            this.pendingResume = null;
            this.controlsRequested = !this.data;
            if (this.data) this.selectTab('Controls');
        };
        this.onShow = () => { this.visible = true; this.watchProcesses(); };
        this.onHide = () => { this.visible = false; this.watchProcesses(); };
        this.escape = e => { if (e.key === 'Escape') api.hideSettingsWindow(); };
        this.report = (_event, data) => {
            if (this.busy && typeof data?.progress === 'number') this.progress = Math.round(data.progress) + '%';
        };
    }

    connectedCallback() {
        super.connectedCallback();
        window.addEventListener('keydown', this.escape);
        window.addEventListener('glass-display-reset', this.restoreDisplay);
        window.addEventListener('glass-open-controls', this.openControls);
        window.addEventListener('glass-window-shown', this.onShow);
        window.addEventListener('glass-window-hidden', this.onHide);
        for (const event of ['SettingsUpdated','ShortcutsUpdated','PresetsUpdated','UserStateChanged']) api['on' + event](this.reload);
        this.stopClickThrough = window.api.clickThrough.subscribe(state => { this.clickThrough = state; });
        this.stopPointerMatch = api.onPointerMatch(state => { this.pointerMatch = state; });
        api.onLocalAIInstallProgress(this.report);
        this.load();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        window.removeEventListener('keydown', this.escape);
        window.removeEventListener('glass-display-reset', this.restoreDisplay);
        window.removeEventListener('glass-open-controls', this.openControls);
        window.removeEventListener('glass-window-shown', this.onShow);
        window.removeEventListener('glass-window-hidden', this.onHide);
        clearInterval(this.processTimer);
        for (const event of ['SettingsUpdated','ShortcutsUpdated','PresetsUpdated','UserStateChanged']) api['removeOn' + event](this.reload);
        this.stopClickThrough?.();
        this.stopPointerMatch?.();
        api.removeOnLocalAIInstallProgress(this.report);
    }

    watchProcesses() {
        clearInterval(this.processTimer);
        if (!this.visible || this.tab !== 'Controls') return;
        const refresh = async () => {
            const data = this.data;
            if (!data) return;
            const current = await api.getProcessSettings().catch(() => null);
            if (current && data === this.data && current.count !== data.processes.count) {
                this.data = { ...data, processes: current };
            }
        };
        refresh();
        this.processTimer = setInterval(refresh, 1500);
    }

    updated(changed) {
        if (changed.has('tab')) this.watchProcesses();
    }

    async changeMode(event) {
        const input = event.target;
        await this.run(() => api.setResourceMode(input.value));
        await this.updateComplete;
        if (!input.isConnected) return;
        const saved = this.shadowRoot.querySelector('.modes input[value="' + this.data.processes.mode + '"]');
        if (saved) {
            saved.checked = true;
            if (!this.shadowRoot.activeElement) saved.focus({ preventScroll: true });
        }
    }

    async load() {
        const request = this.latest = Symbol();
        try {
            const [state, presets, preset, effort, proxy, protect, keys, user, tray, processes, display] = await Promise.all([
                api.getModelSettings(), api.getPresets(), api.getSelectedPresetId(), api.getReasoningEffort(),
                api.getAiProxyUrl(), api.getContentProtectionStatus(), api.getCurrentShortcuts(), api.getCurrentUser(),
                api.getTraySettings(),
                api.getProcessSettings(), this.display || api.getDisplay(),
            ]);
            if (!state.success) throw new Error();
            if (this.latest === request) {
                this.display ??= display;
                const entered = state.data.device?.enabled && !this.data?.device?.enabled;
                this.data = { ...state.data, presets, preset, effort, proxy, protect, keys, user, tray, processes };
                this.tab ||= this.hasModels ? 'Models' : 'Controls';
                if (entered) {
                    this.tab = 'Local';
                    if (!this.busy) this.scan();
                }
                if (this.controlsRequested) this.openControls();
                else if (this.pendingResume) await this.applyResume();
            }
        } catch { this.error = 'Could not load settings. Try again.'; }
    }

    getReleaseState() {
        if (this.error || this.removing) return { canRelease: false };
        if (!this.data || this.busy || this.systemIconsLoading || this.data.device?.downloading) return { canRelease: false, retry: true };
        const inputs = [...this.shadowRoot.querySelectorAll('input:not([type=checkbox],[type=radio],[type=range])')];
        const dirty = inputs.some(input => input.name === 'trayName' ? input.value !== this.data.tray.name
            : input.name === 'proxy' ? input.value !== (this.data.proxy || '') : input.value.length > 0);
        return { canRelease: !dirty, resume: {
            tab: this.tab,
            scroll: this.shadowRoot.querySelector('main').scrollTop,
            expanded: [...this.shadowRoot.querySelectorAll('details')].map((el, i) => el.open ? i : -1).filter(i => i >= 0),
            voice: this.voice,
            whisper: this.whisper,
        } };
    }

    async restoreWindowState(state) {
        this.pendingResume = state;
        if (this.data) await this.applyResume();
    }

    async applyResume() {
        const state = this.pendingResume;
        this.pendingResume = null;
        if (panels.includes(state.tab)) this.tab = state.tab;
        this.voice = state.voice;
        this.whisper = state.whisper;
        await this.updateComplete;
        const details = [...this.shadowRoot.querySelectorAll('details')];
        for (const index of state.expanded || []) if (details[index]) details[index].open = true;
        if (this.shadowRoot.querySelector('.system-icons[open]')) await this.loadSystemIcons();
        await this.updateComplete;
        this.shadowRoot.querySelector('main').scrollTop = Number.isFinite(state.scroll) ? state.scroll : 0;
    }

    async run(task, notice = '', busy = 'Saving…') {
        if (this.busy) return;
        this.busy = busy;
        this.error = this.notice = this.progress = '';
        try {
            const result = await task();
            if (result === false || result?.success === false) throw new Error(result?.error || 'Could not save your changes.');
            this.notice = typeof result === 'string' ? result : notice;
        } catch (e) {
            this.error = e.message || 'Check your connection and try again.';
        } finally {
            await this.load();
            this.busy = '';
        }
    }

    async loadSystemIcons() {
        if (this.systemIconsLoading || this.systemIcons) return;
        this.systemIconsLoading = true;
        this.systemIconsError = '';
        try {
            const result = await api.getSystemTrayIcons();
            if (!result.success) throw new Error(result.error);
            this.systemIcons = result.icons;
        } catch (error) {
            this.systemIconsError = error.message || 'Could not load Windows icons. Try again.';
        } finally {
            this.systemIconsLoading = false;
        }
    }

    model(label, type, models) {
        const selected = this.data.selectedModels[type];
        return html`<glass-select label=${label} .options=${models} .value=${selected}
            placeholder=${models.length ? 'Select a model' : 'Add a provider first'}
            ?disabled=${!!this.busy} @pick=${e => {
                const modelId = e.detail;
                this.run(async () => {
                    if (type === 'stt' && modelId.startsWith('whisper-')) {
                        const result = await api.downloadWhisperModel(modelId);
                        if (!result.success) return result;
                    }
                    return api.setSelectedModel({ type, modelId });
                }, 'Model saved.');
            }}></glass-select>`;
    }

    get hasModels() {
        const { availableLlm, availableStt, connected } = this.data;
        return !!(availableLlm.length || availableStt.length || connected.length);
    }

    modelChoices() {
        if (this.data.device?.enabled) {
            const { models, llm, speech, stt } = this.data.device;
            return html`<div class="empty-models"><h2>Local only</h2>
                <p>${models.find(m => m.id === llm)?.name || 'Choose a local model for answers.'}<br>
                ${speech.find(m => m.id === stt && m.installed)?.name || 'Install Whisper for speech.'}</p>
                <button @click=${() => this.selectTab('Local')}>Manage local models</button></div>`;
        }
        if (!this.hasModels) return html`
            <div class="empty-models">
                <h2>No model connected</h2>
                <p>Use LM Studio or Ollama on this device, or connect a provider with an API key.</p>
                <button @click=${() => this.selectTab('Local')}>On device</button>
                <button class="primary" @click=${() => this.selectTab('Providers')}>Choose a provider</button>
            </div>`;
        const { availableLlm, availableStt, selectedModels, effort } = this.data;
        const levels = textLevels(selectedModels.llm);
        const selectedEffort = resolveEffort(levels, effort);
        return html`
            ${this.model('Answers and summaries', 'llm', availableLlm)}
            <glass-select label="Reasoning effort" id="effort" ?disabled=${!!this.busy || levels.length < 2}
                .options=${levels.map(id => ({ id, name:labels[id] }))} .value=${selectedEffort}
                placeholder=${selectedModels.llm ? 'Not available for this model' : 'Select a model first'}
                @pick=${e => this.run(() => api.setReasoningEffort(e.detail), 'Reasoning level saved.')}></glass-select>
            ${this.model('Speech to text', 'stt', availableStt)}
        `;
    }

    models() {
        const { preset, presets } = this.data;
        return html`
            ${this.modelChoices()}
            <glass-select label="Instruction for Ask" .value=${preset || ''} ?disabled=${!!this.busy}
                .options=${[{ id:'', name:'Default' }, ...presets.map(p => ({ id:p.id, name:p.title }))]}
                @pick=${e => this.run(() => api.setSelectedPresetId(e.detail))}></glass-select>
            <div class="row"><button @click=${() => api.openPersonalizePage()}>Edit instructions ↗</button>
                ${this.hasModels && !this.data.device?.enabled ? html`<button ?disabled=${!!this.busy} @click=${() => this.run(async () => {
                    const { updated, failed } = await api.refreshModels();
                    if (failed.length) throw new Error('Using saved models for ' + failed.join(', ') + '. Check your connection or key.');
                    return updated ? 'Model list updated.' : 'Connect an online provider to update the list.';
                }, '', 'Updating model list…')}>Refresh models</button>` : ''}
            </div>
            ${this.hasModels ? html`<p class="muted">Choose a Realtime model and its instruction in Listen.</p>` : ''}
        `;
    }

    scan() {
        return this.run(() => api.scanDevice(), '', 'Looking for local models…');
    }

    local() {
        const d = this.data.device;
        if (!d) return html`<p>Local models unavailable. Reopen Settings.</p>`;
        const scanned = d.ollama !== undefined;
        const blocked = !!this.busy || d.downloading;
        const voice = d.speech.find(m => m.id === (this.voice || d.stt)) || d.speech[0];
        const chosen = d.models.find(m => m.id === d.llm);
        const needsCli = scanned && !d.cli && !window.api.platform.isWindows;
        return html`<div class="local">
            <div class="row"><label class="check"><input type="checkbox" .checked=${d.enabled} ?disabled=${blocked}
                @change=${e => {
                    const enabled = e.target.checked;
                    e.target.checked = d.enabled;
                    this.run(() => api.configureDevice({ enabled }), enabled ? 'Using local models.' : 'Saved providers are available again.');
                }}>Local only</label>
                <button ?disabled=${blocked} @click=${this.scan}>Scan for models</button></div>
            <p class="comment">${d.enabled ? 'Audio, screenshots and questions stay on this computer.'
                : 'Turn on Local only to use these models. Your API settings will be saved.'}</p>
            ${scanned ? html`<p class="muted">LM Studio · <span class=${d.lmstudio ? 'ready' : ''}>${d.lmstudio ? 'Running' : 'Offline'}</span>
                &nbsp; / &nbsp; Ollama · <span class=${d.ollama ? 'ready' : ''}>${d.ollama ? 'Running' : 'Offline'}</span></p>` : ''}
            ${d.models.length ? html`
                <glass-select id="device-model" label="Answers and summaries" placeholder="Choose a model"
                    ?disabled=${blocked} .value=${d.llm}
                    .options=${d.models.map(m => ({ id:m.id, name:(m.vision ? 'Vision' : 'Text') + ' · ' + m.name }))}
                    @pick=${e => this.run(() => api.configureDevice({ llm:e.detail }))}></glass-select>
                <p class="muted">${chosen?.vision ? 'Vision models can read screenshots.' : 'Choose a vision model for screenshots.'} Pick the voice answer model in Listen.</p>`
                : scanned ? html`<h2>No local models found</h2><p>Open LM Studio or Ollama, download a model and scan again.</p>
                <div class="links"><button @click=${() => window.api.common.openExternal('https://lmstudio.ai/download')}>LM Studio ↗</button>
                <button @click=${() => window.api.common.openExternal('https://ollama.com/download')}>Ollama ↗</button></div>` : ''}
            ${needsCli ? html`<p>Install whisper-cli for voice input. ${window.api.platform.isMacOS
                ? html`Run <code>brew install whisper.cpp</code> and scan again.` : html`Add it to PATH and reopen Glass.`}</p>
                <button @click=${() => window.api.common.openExternal('https://github.com/ggml-org/whisper.cpp#quick-start')}>Whisper setup ↗</button>` : ''}
            ${voice ? html`<glass-select class="divider" id="device-speech" label="Speech to text"
                ?disabled=${blocked} .value=${voice.id} @pick=${e => this.voice = e.detail}
                .options=${d.speech.map(m => ({ id:m.id, name:m.name + ' · ' + (m.installed ? 'Installed' : m.size) }))}></glass-select>
            ${voice.id === d.stt && voice.installed && d.cli ? html`<p class="ready">Ready for Listen</p>`
                : html`<button class="full primary" ?disabled=${blocked || needsCli}
                    @click=${() => this.run(() => api.downloadDevice(voice.id), 'Whisper is ready.', 'Setting up Whisper…')}>
                    ${voice.installed && d.cli ? 'Use ' + voice.name : 'Download ' + voice.name + ' · ' + voice.size}</button>`}` : ''}
            ${scanned && !d.models.some(m => m.id === 'ollama:gemma3:4b') ? html`
                <details ?open=${!d.models.length}><summary>Starter models · about 3.5 GB</summary>
                <p>Gemma 3 4B reads screens and answers questions. Whisper Tiny transcribes speech.</p>
                ${d.ollama ? html`<button class="full" ?disabled=${blocked || needsCli}
                    @click=${() => this.run(async () => {
                        const result = await api.downloadDevice('starter');
                        if (result.success) this.voice = '';
                        return result;
                    }, 'Starter models ready.', 'Downloading models…')}>Download both models</button>`
                    : html`<p>Start Ollama and scan again to download both models.</p>`}
                </details>` : ''}
        </div>`;
    }

    providers() {
        if (this.data.device?.enabled) return html`<h2>Local only is on</h2>
            <p>Turn it off in Local to use your saved providers.</p>
            <button @click=${() => this.selectTab('Local')}>Manage local models</button>`;
        const { config, connected } = this.data;
        return html`
            ${Object.entries(config).filter(([id]) => id !== 'openai-glass').map(([id, provider]) => {
                const saved = connected.includes(id);
                const local = id === 'ollama' || id === 'whisper';
                const whisper = id === 'whisper' && (provider.sttModels.find(m => m.id === this.whisper) || provider.sttModels[0]);
                return html`<details><summary>${provider.name}<span>${saved ? 'Connected' : local ? 'Local' : 'Add key'}</span></summary>
                    ${id === 'openai' ? html`<p>Use your API key for Ask, Realtime and transcription.</p>` : ''}
                    ${id === 'ollama' ? html`<p>Start Ollama first. Glass downloads missing models.</p>` : ''}
                    <form class="row" @submit=${e => {
                        e.preventDefault();
                        const input = e.target.elements.credential;
                        const value = id === 'whisper' ? whisper?.id : input.value.trim();
                        if (!value) return;
                        this.run(async () => {
                            if (id === 'ollama') await connectOllama(value, text => this.busy = text);
                            else {
                                if (id === 'whisper') {
                                    const result = await api.downloadWhisperModel(value);
                                    if (!result.success) return result;
                                }
                                const result = await api.validateKey({ provider:id, key: local ? 'local' : value });
                                if (!result?.success) return result;
                                if (local) return api.setSelectedModel({ type:'stt', modelId:value });
                            }
                            input.value = '';
                        }, provider.name + ' connected.', local ? 'Loading model…' : 'Checking key…');
                    }}>
                        ${id === 'whisper' ? html`<glass-select aria-label="Whisper model" .options=${provider.sttModels}
                            .value=${whisper?.id} ?disabled=${!!this.busy} @pick=${e => this.whisper = e.detail}></glass-select>`
                            : html`<input name="credential" required type=${local ? 'text' : 'password'}
                            autocomplete="off" spellcheck="false" aria-label=${provider.name + (local ? ' model' : ' API key')}
                            placeholder=${local ? 'e.g. llama3.2:3b' : saved ? 'New API key' : 'API key'}>`}
                        <button class="primary" ?disabled=${!!this.busy || (id === 'whisper' && !whisper)}>${local ? 'Load' : saved ? 'Replace' : 'Connect'}</button>
                    </form>
                    ${saved ? html`<div class="row">
                        <button class="danger" ?disabled=${!!this.busy} @click=${() => {
                            if (this.removing !== id) { this.removing = id; return; }
                            this.removing = '';
                            this.run(() => api.removeApiKey(id), provider.name + ' disconnected.');
                        }}>${this.removing === id ? 'Confirm disconnect' : 'Disconnect'}</button>
                        ${this.removing === id ? html`<button @click=${() => this.removing = ''}>Cancel</button>` : ''}
                        ${id === 'ollama' ? html`<button @click=${() => this.run(() => api.shutdownOllama(false))}>Stop Ollama</button>` : ''}
                    </div>` : ''}
                </details>`;
            })}
        `;
    }

    async saveDisplay(key, value) {
        this.display = { ...this.display, [key]: value };
        try {
            if (!await api.setDisplay(key, value)) throw new Error();
        } catch {
            this.error = 'Could not save your appearance settings. Try again.';
            this.display = await api.getDisplay();
        }
    }

    appearance() {
        const { theme, transparency, maxTransparency } = this.display;
        const changed = Object.values(transparency).some(value => value > 0);
        return html`<div class="appearance">
            <h2 id="theme-heading">Theme</h2>
            <div class="themes" role="radiogroup" aria-labelledby="theme-heading">
                ${['dark', 'light'].map(id => html`<label>
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        ${id === 'dark'
                            ? svg`<path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>`
                            : svg`<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>`}
                    </svg>
                    ${id === 'dark' ? 'Dark' : 'Light'}
                    <input type="radio" name="theme" value=${id} .checked=${theme === id}
                        @change=${() => this.saveDisplay('theme', id)}>
                </label>`)}
            </div>
            <glass-color-picker .theme=${theme} .colors=${this.display.colors} .defaults=${this.display.defaults}
                @color-change=${({ detail }) => detail.commit ? this.saveDisplay('colors', detail.colors) : api.previewColors(detail.colors)}>
            </glass-color-picker>
            <div class="row"><h2 id="transparency-heading">Transparency</h2>
                <button class="restore" aria-label="Reset transparency" ?disabled=${!changed}
                    @click=${() => this.saveDisplay('transparency', Object.fromEntries(Object.keys(layers).map(key => [key, 0])))}>Reset</button>
            </div>
            <div class="sliders" role="group" aria-labelledby="transparency-heading">
                ${Object.entries(layers).map(([key, label]) => html`<div class="slider">
                    <label for=${key}>${label}</label>
                    <input id=${key} type="range" min="0" max=${maxTransparency} .value=${String(transparency[key])}
                        aria-valuetext=${transparency[key] + '%'}
                        @input=${e => {
                            const next = { ...this.display.transparency, [key]: e.target.valueAsNumber };
                            this.display = { ...this.display, transparency: next };
                            api.previewTransparency(next);
                        }}
                        @change=${e => this.saveDisplay('transparency', { ...this.display.transparency, [key]: e.target.valueAsNumber })}>
                    <output for=${key}>${transparency[key]}%</output>
                </div>`)}
            </div>
        </div>`;
    }

    controls() {
        const { keys, proxy, protect, user, tray, processes } = this.data;
        return html`
            ${this.appearance()}
            <div class="keys">
                <div class="row">Show or hide Glass <kbd>${keys.toggleVisibility || 'Off'}</kbd></div>
                <label class="option-help">
                    <input type="checkbox" .checked=${tray.showTrayIcon} ?disabled=${!!this.busy}
                        aria-label="Show tray icon" aria-describedby="tray-help"
                        @change=${e => this.run(() => api.setTrayVisible(e.target.checked))}>
                    Show tray icon
                    <span id="tray-help" class="muted">With the icon off, launch Glass again to open Controls.</span>
                </label>
                <label class="check">
                    <input type="checkbox" .checked=${!!this.clickThrough?.enabled} aria-label="Pass clicks through Ask and Listen"
                        @change=${e => window.api.clickThrough.set(e.target.checked)}>
                    Pass clicks through Ask and Listen
                    <kbd>${keys.toggleClickThrough || 'Off'}</kbd>
                </label>
                ${this.clickThrough?.unavailable ? html`<div role="alert">
                    ${this.clickThrough.unavailable} is unavailable. Use the checkbox above or change the shortcut.
                </div>` : ''}
                ${this.pointerMatch ? html`
                    <label class="option-help">
                        <input type="checkbox" .checked=${this.pointerMatch.enabled}
                            ?disabled=${!!this.busy || !this.pointerMatch.available}
                            aria-label="Match the cursor to the app below" aria-describedby="pointer-help"
                            @change=${e => this.run(() => api.setPointerMatch(e.target.checked))}>
                        Match the cursor to the app below
                        <span id="pointer-help" class="muted">${this.pointerMatch.available
                            ? 'Keep Pass clicks off to use Glass buttons and select text. Unsupported areas show an arrow.'
                            : 'Cursor matching is unavailable in this build.'}</span>
                    </label>` : ''}
                <div class="row">Mute or unmute mic <kbd>${keys.toggleMicrophone || 'Off'}</kbd></div>
                <div class="row">Mute or unmute system audio <kbd>${keys.toggleSystemAudio || 'Off'}</kbd></div>
                <div class="row">Show or hide Live guide highlights <kbd>${keys.toggleHighlight || 'Off'}</kbd></div>
                <div class="row">Attach screen in Realtime <kbd>${keys.manualScreenshot || 'Off'}</kbd></div>
                <button @click=${() => api.openShortcutSettingsWindow()}>Edit shortcuts</button>
            </div>
            <label class="check"><input type="checkbox" .checked=${protect} ?disabled=${!!this.busy}
                @change=${() => this.run(() => api.toggleContentProtection().then(() => undefined))}>
                Hide Glass from supported screen captures</label>
            <form @submit=${e => {
                e.preventDefault();
                this.run(() => api.setAiProxyUrl(e.target.elements.proxy.value), 'Proxy settings saved.');
            }}>
                <label>OpenAI proxy
                    <span class="row proxy"><input type="url" name="proxy" placeholder="Direct connection" .value=${proxy}>
                    <button ?disabled=${!!this.busy}>Save</button></span>
                </label>
            </form>
            <div class="performance">
                <div class="row"><h2 id="performance-heading">Performance</h2>
                    <span class="count">${processes.count} ${processes.count === 1 ? 'process' : 'processes'}</span></div>
                <div class="modes" role="radiogroup" aria-labelledby="performance-heading">
                    ${performanceModes.map(mode => html`<label>
                        <input type="radio" name="performance" value=${mode.id} .checked=${processes.mode === mode.id}
                            aria-labelledby=${'mode-' + mode.id} aria-describedby=${'mode-hint-' + mode.id}
                            ?disabled=${!!this.busy} @change=${this.changeMode}>
                        <span id=${'mode-' + mode.id}>${mode.name}</span>
                        <span class="muted" id=${'mode-hint-' + mode.id}>${mode.description}</span>
                    </label>`)}
                </div>
                <p class="muted">You can switch modes during a call. Your drafts and answers stay open.</p>
            </div>
            <div class="tray" role="region" aria-labelledby="tray-heading">
                <h2 id="tray-heading">Icon</h2>
                <form @submit=${e => {
                    e.preventDefault();
                    const input = e.target.elements.trayName;
                    this.run(async () => {
                        const result = await api.setTrayName(input.value);
                        if (result.success) input.value = input.value.trim();
                        return result;
                    }, 'App name saved.');
                }}>
                    <label for="tray-name">App name</label>
                    <div class="row"><input id="tray-name" name="trayName" required maxlength="64" autocomplete="off" .value=${tray.name}>
                        <button ?disabled=${!!this.busy}>Save name</button></div>
                </form>
                <div class="row">
                    <img src=${tray.iconDataUrl} alt="App icon preview">
                    <button ?disabled=${!!this.busy} @click=${() => this.run(async () => {
                        const result = await api.chooseTrayIcon();
                        if (result.canceled) return;
                        return result.success ? 'App icon saved.' : result;
                    }, '', 'Choosing image…')}>Choose image…</button>
                    <button ?disabled=${!!this.busy || (!tray.customIcon && tray.name === 'Glass')}
                        @click=${() => this.run(() => api.resetTray(), 'Default name and icon restored.')}>Reset</button>
                </div>
                <p class="muted">Updates the tray and window titles. ${window.api.platform.isWindows ? 'PNG, JPG or ICO' : 'PNG or JPG'} up to 5 MB. Glass keeps a copy.</p>
                ${window.api.platform.isWindows ? html`
                    <p class="muted">${tray.windows?.supported
                        ? tray.windows.pending ? 'Restart to apply this name and icon in Task Manager.' : 'This name and icon are applied in Task Manager.'
                        : 'Changing the process name and icon requires a packaged Windows build.'}</p>
                    ${tray.windows?.supported ? html`<button class="full" ?disabled=${!!this.busy}
                        @click=${() => this.run(() => api.applyWindowsAppearance(), '', 'Preparing restart…')}>Apply in Windows and restart</button>` : ''}` : ''}
                ${window.api.platform.isWindows ? html`
                    <details class="system-icons" @toggle=${e => { if (e.target.open) this.loadSystemIcons(); }}>
                        <summary>Windows icons</summary>
                        ${this.systemIconsLoading ? html`<p role="status">Loading Windows icons…</p>` : ''}
                        ${this.systemIconsError ? html`<p role="alert">${this.systemIconsError}</p>
                            <button ?disabled=${!!this.busy} @click=${() => this.loadSystemIcons()}>Try again</button>` : ''}
                        ${this.systemIcons ? html`<div class="icon-grid" role="group" aria-label="Windows icons">
                            ${this.systemIcons.map(icon => html`<button type="button" aria-pressed=${tray.systemIconId === icon.id}
                                ?disabled=${!!this.busy} @click=${() => this.run(() => api.setSystemTrayIcon(icon.id), 'App icon saved.')}>
                                <img src=${icon.iconDataUrl} alt=""><span>${icon.label}</span></button>`)}
                        </div>` : ''}
                    </details>` : ''}
            </div>
            ${user?.isLoggedIn ? html`<button @click=${() => api.firebaseLogout()}>Sign out</button>` : ''}
        `;
    }

    selectTab(tab) {
        this.tab = tab;
        if (tab === 'Local') this.scan();
        this.notice = this.error = this.removing = '';
        this.shadowRoot.querySelector('main').scrollTop = 0;
        this.shadowRoot.querySelectorAll('nav button')[panels.indexOf(tab)].focus();
    }

    render() {
        return html`<section>
            <header>Settings<button class="close" aria-label="Close settings" @click=${() => api.hideSettingsWindow()}>×</button></header>
            <nav aria-label="Settings">
                ${panels.map(tab => html`<button aria-pressed=${String(tab === this.tab)} @click=${() => this.selectTab(tab)}>${tab}</button>`)}
            </nav>
            <main class=${this.tab === 'Models' ? 'models' : ''}>${!this.data ? html`<button @click=${this.reload}>Reload settings</button>`
                : this.tab === 'Models' ? this.models() : this.tab === 'Local' ? this.local() : this.tab === 'Providers' ? this.providers() : this.controls()}</main>
            ${this.error ? html`<aside role="alert">${this.error}</aside>` : this.busy || this.notice
                ? html`<aside role="status">${this.busy ? this.busy + ' ' + this.progress : this.notice}</aside>` : ''}
            <footer>
                <button class="quiet" @click=${() => window.api.common.openExternal('https://github.com/AxoRm/glass/releases/latest')}>Latest release ↗</button>
                <button @click=${() => api.quitApplication()}>Quit Glass</button>
            </footer>
        </section>`;
    }
}
customElements.define('settings-view', SettingsView);
