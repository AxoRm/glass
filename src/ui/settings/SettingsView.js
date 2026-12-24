import { html, css, LitElement } from '../assets/lit-core-2.7.4.min.js';
import { connectOllama } from '../app/connectOllama.js';
import { labels, textLevels, resolveEffort } from '../../features/common/ai/reasoning.js';

const api = window.api.settingsView;
const panels = ['Models', 'Providers', 'Controls'];

export class SettingsView extends LitElement {
    static properties = {
        tab: {}, data: {}, busy: {}, notice: {}, error: {}, progress: {}, removing: {},
        systemIcons: {}, systemIconsLoading: {}, systemIconsError: {},
    };

    static styles = css`
        :host {display:block; font:13px/1.45 'Segoe UI',system-ui,sans-serif; color:#f4f6fc; color-scheme:dark}
        * {box-sizing:border-box}
        section {height:100vh; display:flex; flex-direction:column; padding:16px; gap:14px;
            background:#151822; border:1px solid #444854; border-radius:17px}
        header,nav,footer,.row {display:flex; align-items:center; justify-content:space-between; gap:8px}
        header {font-size:18px;font-weight:600; padding-left:3px}
        button,select,input {font:inherit; border:1px solid #404657; background:#282d3b; color:inherit;
            padding:7px 10px; min-height:34px; min-width:0; border-radius:9px}
        button,select {cursor:pointer}
        button {font-weight:550; flex-shrink:0}
        input::placeholder {color:#b4bdce}
        .row select,.row input:not([type=checkbox]) {flex:1; width:0}
        button:hover {background:#3a4050}
        button.close {padding:0 10px; font-size:19px; line-height:1; border:none; background:#292d39}
        :focus-visible {outline:2px solid #abf2da; outline-offset:1px}
        :disabled {opacity:.55;cursor:default}
        select,input,.full {width:100%}
        nav {padding:4px; background:#0f1119; border-radius:12px;gap:3px;flex-wrap:wrap}
        nav button {flex:1 1 max-content; border:none; color:#bdc4d2; background:none}
        nav button[aria-pressed=true],.primary {color:#152921; background:#abf2da}
        nav button[aria-pressed=true]:hover,.primary:hover {background:#c9faea}
        main {min-height:0; flex:1; overflow:auto; padding:3px; scrollbar-width:thin}
        label {display:grid; gap:6px; margin:0 0 15px; font-weight:550}
        label input,label select {font-weight:400}
        .models label {gap:4px; margin-bottom:10px; grid-template-columns:minmax(0,1fr)}
        .models .row {flex-wrap:wrap}
        .models select {padding-block:6px}
        .models p {margin-bottom:0}
        .empty-models {padding-bottom:18px; border-bottom:1px solid #343946; margin-bottom:16px}
        .empty-models h2 {margin-bottom:4px}
        .empty-models p {margin:0 0 12px}
        .models select:disabled {opacity:1;color:#bdc4d2}
        p {color:#c1cada; margin:8px 0 12px; line-height:1.55}
        .muted {font-size:12px; color:#c1cada}
        footer {border-top:1px solid #343946; padding-top:12px;flex-wrap:wrap}
        .quiet {background:transparent; color:#abf2da; border:none}
        .danger, [role=alert] {color:#ffb6bd}
        [role=status] {color:#abf2da}
        aside {max-height:58px; overflow:auto; overflow-wrap:anywhere; padding:0 3px}
        details {border-bottom:1px solid #343946; padding:9px 0}
        summary {cursor:pointer; padding:6px 0; font-weight:600}
        summary span {font-weight:400; float:right; color:#abf2da}
        details .row {margin:8px 0}
        .check {display:flex; align-items:center; gap:10px}
        [type=checkbox] {width:17px; min-height:17px; margin:0; accent-color:#abf2da}
        kbd {font:12px system-ui; color:#c1cada}
        .keys {margin-bottom:20px;display:grid;gap:8px}
        .tray {border-top:1px solid #343946; padding-top:16px; margin-top:18px}
        h2 {font-size:14px; margin:0 0 12px}
        .tray .row {justify-content:flex-start; flex-wrap:wrap}
        .tray img {width:40px;height:40px;object-fit:contain;flex-shrink:0;
            background:#0f1119; padding:6px; border:1px solid #404657;border-radius:9px}
        .tray form {margin-bottom:15px}
        .tray form label {margin-bottom:6px}
        .tray form .row {flex-wrap:nowrap}
        .tray p {margin:8px 0 14px}
        .system-icons {border:0; padding:0}
        .system-icons summary {color:#abf2da; font-weight:550}
        .icon-grid {display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,7em),1fr));
            gap:8px; margin:8px 0 12px; font-size:12px}
        .icon-grid button {display:flex; flex-direction:column; align-items:center; gap:5px;
            min-width:0; padding:8px 3px; font:inherit}
        .icon-grid button[aria-pressed=true] {position:relative; border-color:#abf2da; background:#243d37; color:#cefaeb}
        .icon-grid button[aria-pressed=true]::after {content:""; position:absolute; top:7px; right:10px;
            width:5px; height:10px; border:solid currentColor; border-width:0 2px 2px 0; transform:rotate(45deg)}
        .icon-grid img {width:28px; height:28px; padding:0; border:0; border-radius:0; background:transparent}
    `;

    constructor() {
        super();
        this.tab = '';
        this.reload = () => this.load();
        this.escape = e => { if (e.key === 'Escape') api.hideSettingsWindow(); };
        this.report = (_event, data) => {
            if (this.busy && typeof data?.progress === 'number') this.progress = Math.round(data.progress) + '%';
        };
    }

    connectedCallback() {
        super.connectedCallback();
        window.addEventListener('keydown', this.escape);
        for (const event of ['SettingsUpdated','ShortcutsUpdated','PresetsUpdated','UserStateChanged']) api['on' + event](this.reload);
        api.onLocalAIInstallProgress(this.report);
        this.load();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        window.removeEventListener('keydown', this.escape);
        for (const event of ['SettingsUpdated','ShortcutsUpdated','PresetsUpdated','UserStateChanged']) api['removeOn' + event](this.reload);
        api.removeOnLocalAIInstallProgress(this.report);
    }

    async load() {
        const request = this.latest = Symbol();
        try {
            const [state, presets, preset, effort, proxy, protect, keys, user, tray] = await Promise.all([
                api.getModelSettings(), api.getPresets(), api.getSelectedPresetId(), api.getReasoningEffort(),
                api.getAiProxyUrl(), api.getContentProtectionStatus(), api.getCurrentShortcuts(), api.getCurrentUser(),
                api.getTraySettings(),
            ]);
            if (!state.success) throw new Error();
            if (this.latest === request) {
                this.data = { ...state.data, presets, preset, effort, proxy, protect, keys, user, tray };
                this.tab ||= this.hasModels ? 'Models' : 'Controls';
            }
        } catch { this.error = 'Could not load settings. Try again.'; }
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
        return html`<label>${label}
            <select ?disabled=${!!this.busy || !models.length} @change=${e => {
                const modelId = e.target.value;
                this.run(async () => {
                    if (type === 'stt' && modelId.startsWith('whisper-')) {
                        const result = await api.downloadWhisperModel(modelId);
                        if (!result.success) return result;
                    }
                    return api.setSelectedModel({ type, modelId });
                }, 'Model saved.');
            }}>
                ${!models.length || !selected ? html`<option value="" disabled selected>${models.length ? 'Select a model' : 'Add a provider first'}</option>` : ''}
                ${models.map(m => html`<option value=${m.id} ?selected=${m.id === selected}>${m.name}</option>`)}
            </select>
        </label>`;
    }

    get hasModels() {
        const { availableLlm, availableStt, connected } = this.data;
        return !!(availableLlm.length || availableStt.length || connected.length);
    }

    modelChoices() {
        if (!this.hasModels) return html`
            <div class="empty-models">
                <h2>No model connected</h2>
                <p>Use Ollama locally or add an API key to get answers. You can edit instructions without a model.</p>
                <button class="primary" @click=${() => this.selectTab('Providers')}>Choose a provider</button>
            </div>`;
        const { availableLlm, availableStt, selectedModels, effort } = this.data;
        const levels = textLevels(selectedModels.llm);
        const selectedEffort = resolveEffort(levels, effort);
        return html`
            ${this.model('Answers and summaries', 'llm', availableLlm)}
            <label>Reasoning effort
                <select id="effort" ?disabled=${!!this.busy || levels.length < 2}
                    @change=${e => this.run(() => api.setReasoningEffort(e.target.value), 'Reasoning level saved.')}>
                    ${levels.length ? levels.map(value => html`<option value=${value} .selected=${value === selectedEffort}>${labels[value]}</option>`)
                        : html`<option value="">${selectedModels.llm ? 'Not available for this model' : 'Select a model first'}</option>`}
                </select>
            </label>
            ${this.model('Speech to text', 'stt', availableStt)}
        `;
    }

    models() {
        const { preset, presets } = this.data;
        return html`
            ${this.modelChoices()}
            <label>Instruction for Ask
                <select ?disabled=${!!this.busy} @change=${e => this.run(() => api.setSelectedPresetId(e.target.value))}>
                    <option value="" ?selected=${!preset}>Default</option>
                    ${presets.map(p => html`<option value=${p.id} ?selected=${preset === p.id}>${p.title}</option>`)}
                </select>
            </label>
            <div class="row"><button @click=${() => api.openPersonalizePage()}>Edit instructions ↗</button>
                ${this.hasModels ? html`<button ?disabled=${!!this.busy} @click=${() => this.run(async () => {
                    const { updated, failed } = await api.refreshModels();
                    if (failed.length) throw new Error('Using saved models for ' + failed.join(', ') + '. Check your connection or key.');
                    return updated ? 'Model list updated.' : 'Connect an online provider to update the list.';
                }, '', 'Updating model list…')}>Refresh models</button>` : ''}
            </div>
            ${this.hasModels ? html`<p class="muted">Choose a Realtime model and its instruction in Listen.</p>` : ''}
        `;
    }

    providers() {
        const { config, connected } = this.data;
        return html`
            ${Object.entries(config).filter(([id]) => id !== 'openai-glass').map(([id, provider]) => {
                const saved = connected.includes(id);
                const local = id === 'ollama' || id === 'whisper';
                return html`<details><summary>${provider.name}<span>${saved ? 'Connected' : local ? 'Local' : 'Add key'}</span></summary>
                    ${id === 'openai' ? html`<p>Use your API key for Ask, Realtime and transcription.</p>` : ''}
                    ${id === 'ollama' ? html`<p>Start Ollama first. Glass downloads missing models.</p>` : ''}
                    <form class="row" @submit=${e => {
                        e.preventDefault();
                        const input = e.target.elements.credential;
                        const value = input.value.trim();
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
                        ${id === 'whisper' ? html`<select name="credential" aria-label="Whisper model">
                            ${provider.sttModels.map(m => html`<option value=${m.id}>${m.name}</option>`)}
                        </select>` : html`<input name="credential" required type=${local ? 'text' : 'password'}
                            autocomplete="off" spellcheck="false" aria-label=${provider.name + (local ? ' model' : ' API key')}
                            placeholder=${local ? 'e.g. llama3.2:3b' : saved ? 'New API key' : 'API key'}>`}
                        <button class="primary" ?disabled=${!!this.busy}>${local ? 'Load' : saved ? 'Replace' : 'Connect'}</button>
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

    controls() {
        const { keys, proxy, protect, user, tray } = this.data;
        return html`
            <div class="keys">
                <div class="row">Show or hide Glass <kbd>${keys.toggleVisibility || 'Off'}</kbd></div>
                <div class="row">Mute or unmute mic <kbd>${keys.toggleMicrophone || 'Off'}</kbd></div>
                <div class="row">Mute or unmute system audio <kbd>${keys.toggleSystemAudio || 'Off'}</kbd></div>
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
                    <span class="row"><input type="url" name="proxy" placeholder="Direct connection" .value=${proxy}>
                    <button ?disabled=${!!this.busy}>Save</button></span>
                </label>
            </form>
            <div class="tray" role="region" aria-labelledby="tray-heading">
                <h2 id="tray-heading">Tray icon</h2>
                <form @submit=${e => {
                    e.preventDefault();
                    const input = e.target.elements.trayName;
                    this.run(async () => {
                        const result = await api.setTrayName(input.value);
                        if (result.success) input.value = input.value.trim();
                        return result;
                    }, 'Tray name saved.');
                }}>
                    <label for="tray-name">Tray name</label>
                    <div class="row"><input id="tray-name" name="trayName" required maxlength="64" autocomplete="off" .value=${tray.name}>
                        <button ?disabled=${!!this.busy}>Save name</button></div>
                </form>
                <div class="row">
                    <img src=${tray.iconDataUrl} alt="Tray icon preview">
                    <button ?disabled=${!!this.busy} @click=${() => this.run(async () => {
                        const result = await api.chooseTrayIcon();
                        if (result.canceled) return;
                        return result.success ? 'Tray icon saved.' : result;
                    }, '', 'Choosing image…')}>Choose image…</button>
                    <button ?disabled=${!!this.busy || (!tray.customIcon && tray.name === 'Glass')}
                        @click=${() => this.run(() => api.resetTray(), 'Default tray restored.')}>Reset tray</button>
                </div>
                <p class="muted">The name appears on hover and in the tray menu. ${window.api.platform.isWindows ? 'PNG, JPG or ICO' : 'PNG or JPG'} up to 5 MB. Glass keeps a copy of the image.</p>
                ${window.api.platform.isWindows ? html`
                    <details class="system-icons" @toggle=${e => { if (e.target.open) this.loadSystemIcons(); }}>
                        <summary>Windows icons</summary>
                        ${this.systemIconsLoading ? html`<p role="status">Loading Windows icons…</p>` : ''}
                        ${this.systemIconsError ? html`<p role="alert">${this.systemIconsError}</p>
                            <button ?disabled=${!!this.busy} @click=${() => this.loadSystemIcons()}>Try again</button>` : ''}
                        ${this.systemIcons ? html`<div class="icon-grid" role="group" aria-label="Windows icons">
                            ${this.systemIcons.map(icon => html`<button type="button" aria-pressed=${tray.systemIconId === icon.id}
                                ?disabled=${!!this.busy} @click=${() => this.run(() => api.setSystemTrayIcon(icon.id), 'Tray icon saved.')}>
                                <img src=${icon.iconDataUrl} alt=""><span>${icon.label}</span></button>`)}
                        </div>` : ''}
                    </details>` : ''}
            </div>
            ${user?.isLoggedIn ? html`<button @click=${() => api.firebaseLogout()}>Sign out</button>` : ''}
        `;
    }

    selectTab(tab) {
        this.tab = tab;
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
                : this.tab === 'Models' ? this.models() : this.tab === 'Providers' ? this.providers() : this.controls()}</main>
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
