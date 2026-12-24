import { html, css, LitElement } from '../assets/lit-core-2.7.4.min.js';
import './stt/SttView.js';
import './summary/SummaryView.js';
import { labels, realtimeLevels, resolveEffort } from '../../features/common/ai/reasoning.js';

const api = window.api.listenView;
const sources = { both: 'Microphone + system audio', mic: 'Microphone', system: 'System audio' };
const filters = { near_field: 'Headset or close mic', far_field: 'Laptop or room mic', off: 'Off' };
const languages = { en:'English', ru:'Русский', es:'Español', fr:'Français', de:'Deutsch', ja:'日本語', ko:'한국어', zh:'中文', pt:'Português' };

export class ListenView extends LitElement {
    static properties = {
        phase: {state:true}, options: {state:true}, mode: {state:true}, responses: {state:true},
        muted: {state:true}, source: {state:true}, error: {state:true}, keys: {state:true},
        model: {state:true}, effort: {state:true}, noiseReduction: {state:true}, presetId: {state:true}, language: {state:true},
        updatingFilter: {state:true}, filterError: {state:true},
        preview: {state:true}, displayId: {state:true}, working: {state:true},
        showSummary: {state:true}, copied: {state:true}, elapsed: {state:true},
    };
    static styles = css`
        :host {display:block; color:#f6f7fa; font:14px/1.45 'Segoe UI',system-ui,sans-serif; color-scheme:dark}
        * {box-sizing:border-box}
        section {height:100vh; display:flex; flex-direction:column; gap:12px; padding:16px; border-radius:18px;
            background:rgba(21,24,34,.97); border:1px solid #444854; overflow:auto; scrollbar-width:thin}
        section.setup {gap:8px}
        section.setup > * {flex-shrink:0}
        header,footer,.row {display:flex; align-items:center; justify-content:space-between; gap:10px;}
        header {font-size:17px;font-weight:600;flex-wrap:wrap}
        button,select {font:inherit; font-size:13px; padding:6px 10px; border-radius:9px; background:#2c303e;
            color:inherit; border:1px solid #484e60; cursor:pointer;}
        select {width:100%; min-width:0;}
        button:hover {background:#3a4150}
        button[aria-pressed=true],.start {background:#abf2da;color:#152921;border-color:#abf2da;font-weight:600}
        button:focus-visible,select:focus-visible {outline:2px solid #a2dcff;outline-offset:2px}
        button:disabled {opacity:.55;cursor:default}
        .modes {display:grid;grid-template-columns:1fr 1fr;gap:6px}
        .fields {display:grid;gap:6px}
        label {display:grid;grid-template-columns:116px minmax(0,1fr);align-items:center;font-size:13px;color:#d9dce6}
        select:disabled {color:#c0c6d6;cursor:default;opacity:1}
        .inputs {display:flex;flex-wrap:wrap;gap:7px;align-items:stretch}
        .inputs button {flex:1 1 98px;padding:7px 6px}
        .inputs .system {flex-basis:145px}
        .muted:hover {background:#773b52}
        .inputs kbd {display:block;font:11px/1.5 system-ui;color:#c0c6d6;overflow-wrap:anywhere}
        .inputs .muted kbd {color:#ffd9e1}
        .actions {display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
        .actions p {font-size:12px;overflow-wrap:anywhere}
        @media (max-width:380px) {label {grid-template-columns:1fr;gap:3px}}
        .error,.stop {color:#ffb6ba}
        .muted {background:#613648;color:white;border-color:#9c4e6a}
        p {margin:0;color:#c0c6d6;font-size:13px}
        .start {margin-top:auto;width:100%;min-height:40px}
        .answers {flex:1;min-height:90px;overflow:auto;scrollbar-width:thin}
        article {padding:14px 0;border-top:1px solid #3c4250;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
        article:first-child {font-size:16px}
        .live {color:#abf2da;font-variant-numeric:tabular-nums}
        .close {font-size:18px;padding:0;width:30px;height:30px}
        .views {min-height:0;flex:1;overflow:auto}
        .screen {display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}
        .screen kbd {font:12px system-ui;color:#c0c6d6}
        .preview {min-height:min-content;display:grid;grid-template-rows:auto minmax(96px,1fr) auto;gap:7px;flex:1 0 auto}
        .preview img {contain:size;min-width:0;min-height:0;width:100%;height:100%;object-fit:contain;background:#0f1119;border-radius:8px}
        .preview button {flex:1;min-width:0;overflow-wrap:anywhere}
        .preview .row {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9em),1fr))}
        .preview p {overflow-wrap:anywhere}
        .preview .newer {font-size:12px;padding:4px 8px;grid-row:3}
        .send {background:#abf2da;color:#152921;font-weight:600}
        .send:hover,.start:hover {background:#c9faea}
        .badge {color:#abf2da;font-size:12px;display:block;margin-bottom:3px}
        [hidden] {display:none!important}
    `;

    constructor() {
        super();
        this.phase = 'setup';
        this.responses = [];
        this.keys = {};
        this.muted = {};
    }

    connectedCallback() {
        super.connectedCallback();
        this.unsubscribe = api.subscribe((event, data) => {
            if (event === 'listen:state') this.setPhase(data);
            if (event === 'listen:muted') this.muted = data;
            if (event === 'listen:notice') this.error = data;
            if (event === 'listen:working') this.working = data;
            if (event === 'listen:screen') {
                const moveFocus = !data || this.preview?.id !== data.id || this.preview?.at !== data.at;
                this.preview = data;
                this.error = '';
                if (moveFocus) this.updateComplete.then(() => this.shadowRoot.querySelector(data ? '.preview' : '.screen')?.focus());
            }
            if (event === 'shortcuts-updated') this.keys = data;
            if (event === 'listen:answer') {
                this.responses = [data, ...this.responses.filter(r => r.id !== data.id)].slice(0, 20);
                this.copied = false;
            }
        });
        this.refresh = () => { if (this.phase === 'setup') this.load(true); };
        window.api.settingsView.onPresetsUpdated(this.refresh);
        window.api.settingsView.onSettingsUpdated(this.refresh);
        this.load();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.unsubscribe?.();
        clearInterval(this.timer);
        window.api.settingsView.removeOnPresetsUpdated(this.refresh);
        window.api.settingsView.removeOnSettingsUpdated(this.refresh);
    }

    async load(keep = false) {
        const request = this.latest = Symbol();
        try {
            const [options, keys] = await Promise.all([api.options(), window.api.settingsView.getCurrentShortcuts()]);
            if (this.phase !== 'setup' || this.latest !== request) return;
            if (!keep || !this.options || this.options.local !== options.local) {
                this.mode = options.mode;
                this.source = options.source;
                this.model = options.model;
                this.effort = options.reasoningEffort;
                this.noiseReduction = options.noiseReduction;
                this.presetId = options.presetId;
                this.language = options.language;
                this.displayId = options.displayId;
            }
            if (!options.realtime.some(m => m.id === this.model)) this.model = options.realtime[0]?.id || '';
            if (!options.presets.some(p => p.id === this.presetId)) this.presetId = '';
            this.options = options;
            this.keys = keys;
        } catch { this.error = 'Could not load audio settings. Reopen Listen.'; }
    }

    setPhase({ phase, error }) {
        this.phase = phase;
        this.preview = null;
        this.working = '';
        this.error = error;
        this.updatingFilter = null;
        this.filterError = '';
        clearInterval(this.timer);
        if (phase === 'setup') this.load(Boolean(error));
        if (phase === 'connecting') {
            this.muted = {};
            this.responses = [];
            this.showSummary = false;
            this.copied = false;
            this.elapsed = '00:00';
        }
        if (phase === 'active') {
            const start = Date.now();
            this.timer = setInterval(() => {
                const seconds = Math.floor((Date.now() - start) / 1000);
                this.elapsed = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
            }, 1000);
        }
    }

    async start() {
        if (this.phase !== 'setup') return;
        const options = {
            mode: this.mode, source: this.source, model: this.model, presetId: this.presetId, language: this.language,
            reasoningEffort: resolveEffort(realtimeLevels(this.model), this.effort, 'low'),
            noiseReduction: this.noiseReduction,
            local: this.options.local, displayId: this.displayId,
        };
        this.setPhase({phase:'connecting'});
        try { await api.start(options); }
        catch { this.setPhase({ phase:'setup', error:'Could not start. Check the connection and try again.' }); }
    }

    async copy() {
        try {
            const text = this.mode === 'realtime' ? this.responses[0]?.text
                : this.showSummary ? this.shadowRoot.querySelector('summary-view')?.getSummaryText()
                : this.shadowRoot.querySelector('stt-view')?.getTranscriptText();
            if (!text) return;
            await navigator.clipboard.writeText(text);
            this.copied = true;
            setTimeout(() => { this.copied = false; }, 1500);
        } catch { this.error = 'Cannot copy to clipboard.'; }
    }

    async changeFilter(event) {
        const select = event.target;
        const value = select.value;
        if (this.phase === 'setup') {
            this.noiseReduction = value;
            return;
        }
        const request = this.updatingFilter = Symbol();
        this.filterError = '';
        try {
            const result = await api.setNoiseFilter(value);
            if (this.updatingFilter !== request) return;
            if (!result.success) throw new Error();
            this.noiseReduction = value;
            if (!result.saved) this.filterError = 'Filter applied for this session only.';
        } catch {
            if (this.updatingFilter !== request) return;
            select.value = this.noiseReduction;
            this.filterError = 'Filter change not confirmed. Try again.';
        } finally {
            if (this.updatingFilter === request) this.updatingFilter = null;
        }
    }

    renderFilter() {
        return html`<label>${this.updatingFilter ? 'Applying…' : 'Noise filter'}
            <select id="noise" aria-label="Noise filter" ?disabled=${!!this.updatingFilter} @change=${this.changeFilter}>
                ${Object.entries(filters).map(([id,name]) => html`<option value=${id} .selected=${id === this.noiseReduction}>${name}</option>`)}
            </select>
        </label>${this.filterError ? html`<p class="error" role="alert">${this.filterError}</p>` : ''}`;
    }

    renderSetup() {
        if (!this.options) return html`<p>Loading audio settings…</p>`;
        const { realtime, presets, stt, local, displays = [] } = this.options;
        const levels = realtimeLevels(this.model);
        const selectedEffort = resolveEffort(levels, this.effort, 'low');
        const live = this.mode === 'realtime';
        const available = live ? realtime.length && (!local || stt) : stt;
        const vision = live && realtime.find(m => m.id === this.model)?.vision;
        return html`
            <header>Listen <button class="close" aria-label="Close Listen" @click=${() => api.close()}>×</button></header>
            <div class="modes">
                <button aria-pressed=${String(live)} @click=${() => this.mode = 'realtime'}>Realtime</button>
                <button aria-pressed=${String(!live)} @click=${() => this.mode = 'transcript'}>Transcript</button>
            </div>
            <div class="fields">
                ${live ? html`<label>${local ? 'Local model' : 'Model'}<select id="model" ?disabled=${!realtime.length} @change=${e => this.model = e.target.value}>
                    ${!realtime.length ? html`<option value="">${local ? 'No local models' : this.options.connected ? 'No Realtime models' : 'Add an OpenAI key'}</option>` : ''}
                    ${realtime.map(m => html`<option value=${m.id} .selected=${m.id === this.model}>${m.name}</option>`)}
                </select></label>` : ''}
                ${live && !local ? html`
                <label>Reasoning effort<select id="effort" ?disabled=${!levels.length} @change=${e => this.effort = e.target.value}>
                    ${levels.length ? levels.map(value => html`<option value=${value} .selected=${value === selectedEffort}>${labels[value]}</option>`)
                        : html`<option value="">${available ? 'Requires Realtime 2' : 'Select a model first'}</option>`}
                </select></label>` : html`<p>Speech model · ${stt || 'None'}</p>
                    <label>Language<select id="language" @change=${e => this.language = e.target.value}>${Object.entries(local ? {auto:'Detect language', ...languages} : languages).map(([id,name]) =>
                        html`<option value=${id} .selected=${id === this.language}>${name}</option>`)}</select></label>`}
                <label>Audio source<select id="source" @change=${e => this.source = e.target.value}>
                    ${Object.entries(sources).map(([id,name]) => html`<option value=${id} ?selected=${id === this.source}>${name}</option>`)}
                </select></label>
                ${live && !local ? this.renderFilter() : ''}
                ${vision && displays.length > 1 ? html`<label>Screenshot<select id="display" @change=${e => this.displayId = e.target.value}>
                    <option value="" .selected=${!this.displayId}>Primary display</option>
                    ${displays.map(d => html`<option value=${d.id} .selected=${d.id === this.displayId}>${d.name}</option>`)}
                </select></label>` : ''}
                <label>Instruction<select id="preset" title=${presets.find(p => p.id === this.presetId)?.title || ''}
                    @change=${e => this.presetId = e.target.value}>
                    <option value="" .selected=${!this.presetId}>${live ? 'Answer questions' : 'Meeting notes'}</option>
                    ${presets.map(p => html`<option value=${p.id} .selected=${p.id === this.presetId}>${p.title}</option>`)}
                </select></label>
            </div>
            <div class="actions"><button @click=${() => window.api.settingsView.openPersonalizePage()}>Edit instructions ↗</button>
                ${this.source !== 'system' && this.keys.toggleMicrophone ? html`<p>Mic · ${this.keys.toggleMicrophone}</p>` : ''}
                ${this.source !== 'mic' && this.keys.toggleSystemAudio ? html`<p>System · ${this.keys.toggleSystemAudio}</p>` : ''}
            </div>
            <p>${local ? !available ? 'Choose a local model and install Whisper in Settings → Local.'
                : live ? 'Whisper transcribes each phrase on this computer. Get permission before listening.'
                : 'Glass saves transcripts on this computer. Get permission before recording.'
                : !available ? live ? this.options.connected ? 'No Realtime models for this key. Check access and refresh models in Settings.' : 'Connect your OpenAI API key in Settings → Providers or choose Local.' : 'Set up a speech model in Settings.'
                : live ? 'OpenAI receives the selected audio and may charge for use. Ask everyone for permission before starting.'
                : 'Glass saves transcripts and sends them to your model for summaries. Get permission before recording.'}</p>
            <button class="start" ?disabled=${!available} @click=${this.start}>${live ? 'Start Realtime' : 'Start transcript'}</button>
        `;
    }

    inputButton(channel, name, key) {
        if (this.source !== 'both' && this.source !== channel) return '';
        const muted = this.muted[channel];
        const label = (muted ? 'Unmute ' : 'Mute ') + name;
        return html`<button class=${channel + (muted ? ' muted' : '')} aria-label=${label}
            @click=${() => api.toggleInput(channel)}>${label}${key ? html`<kbd>${key}</kbd>` : ''}</button>`;
    }

    inputStatus() {
        if (this.source === 'mic') return this.muted.mic ? 'Microphone muted' : 'Microphone on';
        if (this.source === 'system') return this.muted.system ? 'System audio muted' : 'System audio on';
        return (this.muted.mic ? 'Microphone muted' : 'Microphone on') + ' · ' + (this.muted.system ? 'System audio muted' : 'System audio on');
    }

    renderScreen() {
        const { id, late, url, display, at, next } = this.preview;
        const time = stamp => new Date(stamp).toLocaleTimeString([], { hour12:false });
        const send = () => api.screen('send', id);
        const cancel = () => api.screen('cancel', id);
        return html`<div class="preview" tabindex="-1" role="group" aria-label="Screenshot preview"
            @keydown=${e => {
                if (e.key === 'Escape') cancel();
                if (e.key === 'Enter' && e.target === e.currentTarget && !e.repeat) send();
            }}>
            <p>${late ? 'Update the last answer' : 'Attach to this question'} · ${time(at)} · ${display}</p>
            <img src=${url} alt="Screenshot to attach">
            ${next ? html`<button class="newer" @click=${() => api.screen('retarget', id, next.id)}>Use newer question · ${time(next.at)}</button>` : ''}
            <div class="row"><button @click=${cancel}>Cancel</button>
                <button class="send" @click=${send}>${this.options.local ? 'Use screenshot' : 'Send to OpenAI'}</button>
            </div>
        </div>`;
    }

    renderSession() {
        const stopped = this.phase === 'stopped';
        const live = this.mode === 'realtime';
        return html`
            <header>${live ? 'Realtime' : 'Transcript'}
                <span class="live" role=${this.phase === 'active' ? 'timer' : 'status'}>${stopped ? 'Stopped' : this.phase === 'connecting' ? 'Connecting…' : '● ' + this.elapsed}</span>
                <button class="stop" @click=${() => stopped ? api.close() : api.stop()}>${stopped ? 'Done' : 'Stop'}</button>
            </header>
            <p role="status">${stopped || this.phase === 'connecting' ? sources[this.source] : this.inputStatus()}</p>
            ${live && !this.options?.local && this.phase === 'active' && !this.preview ? this.renderFilter() : ''}
            ${this.preview ? this.renderScreen() : live ? html`<div class="answers" aria-live="polite">
                ${this.working ? html`<p class="badge" role="status">${this.working}</p>` : ''}
                ${this.responses.length ? this.responses.map(r => html`<article aria-busy=${String(!r.done)}>${r.screen ? html`<span class="badge">With screenshot</span>` : ''}${r.text}</article>`)
                    : this.working ? '' : html`<p>${stopped ? 'No answers this session.' : 'Answers will appear here as you speak.'}</p>`}
            </div>` : html`
                <div class="modes">
                    <button aria-pressed=${String(!this.showSummary)} @click=${() => this.showSummary = false}>Transcript</button>
                    <button aria-pressed=${String(this.showSummary)} @click=${() => this.showSummary = true}>Summary</button>
                </div>
                <div class="views">
                    <stt-view .isVisible=${!this.showSummary}></stt-view>
                    <summary-view .isVisible=${this.showSummary} .hasCompletedRecording=${stopped}></summary-view>
                </div>
            `}
            ${live && !this.preview && this.phase === 'active' && this.options?.realtime.find(m => m.id === this.model)?.vision
                ? html`<button class="screen" @click=${() => api.screen('capture')}>Attach screen
                    ${this.keys.manualScreenshot ? html`<kbd>${this.keys.manualScreenshot}</kbd>` : ''}
                </button>` : ''}
            <footer class="inputs">
                ${!stopped ? this.inputButton('mic', 'mic', this.keys.toggleMicrophone) : ''}
                ${!stopped ? this.inputButton('system', 'system audio', this.keys.toggleSystemAudio) : ''}
                <button ?disabled=${live && !this.responses.length} @click=${this.copy}>${this.copied ? 'Copied' : live ? 'Copy answer' : 'Copy'}</button>
            </footer>
        `;
    }

    render() {
        return html`<section class=${this.phase === 'setup' ? 'setup' : ''}>${this.error ? html`<p class="error" role="alert">${this.error}</p>` : ''}
            ${this.phase === 'setup' ? this.renderSetup() : this.renderSession()}
        </section>`;
    }
}

customElements.define('listen-view', ListenView);
