import { html, css, LitElement } from '../assets/lit-core-2.7.4.min.js';
import './stt/SttView.js';
import './summary/SummaryView.js';

const api = window.api.listenView;
const sources = { both: 'Microphone + system audio', mic: 'Microphone', system: 'System audio' };
const languages = { en:'English', ru:'Русский', es:'Español', fr:'Français', de:'Deutsch', ja:'日本語', ko:'한국어', zh:'中文', pt:'Português' };

export class ListenView extends LitElement {
    static properties = {
        phase: {state:true}, options: {state:true}, mode: {state:true}, responses: {state:true},
        muted: {state:true}, source: {state:true}, error: {state:true}, shortcut: {state:true},
        showSummary: {state:true}, copied: {state:true}, elapsed: {state:true},
    };
    static styles = css`
        :host {display:block; color:#f6f7fa; font:14px/1.45 'Segoe UI',system-ui,sans-serif; color-scheme:dark}
        * {box-sizing:border-box}
        section {height:100vh; display:flex; flex-direction:column; gap:14px; padding:19px; border-radius:18px;
            background:rgba(21,24,34,.97); border:1px solid #444854; overflow:auto;}
        header,footer,.row {display:flex; align-items:center; justify-content:space-between; gap:10px;}
        header {font-size:17px;font-weight:600}
        button,select {font:inherit; font-size:13px; padding:8px 12px; border-radius:9px; background:#2c303e;
            color:inherit; border:1px solid #484e60; cursor:pointer;}
        select {width:100%; min-width:0;}
        button:hover {background:#3a4150}
        button[aria-pressed=true],.start {background:#abf2da;color:#152921;border-color:#abf2da;font-weight:600}
        button:focus-visible,select:focus-visible {outline:2px solid #a2dcff;outline-offset:2px}
        button:disabled {opacity:.55;cursor:default}
        .modes {display:grid;grid-template-columns:1fr 1fr;gap:6px}
        .fields {display:grid;gap:12px}
        label {display:grid;grid-template-columns:100px minmax(0,1fr);align-items:center;font-size:13px;color:#d9dce6}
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
        [hidden] {display:none!important}
    `;

    constructor() {
        super();
        this.phase = 'setup';
        this.responses = [];
        this.shortcut = '';
    }

    connectedCallback() {
        super.connectedCallback();
        this.unsubscribe = api.subscribe((event, data) => {
            if (event === 'listen:state') this.setPhase(data);
            if (event === 'listen:muted') this.muted = data;
            if (event === 'listen:notice') this.error = data;
            if (event === 'shortcuts-updated') this.shortcut = data.toggleMicrophone;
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
        try {
            const [options, keys] = await Promise.all([api.options(), window.api.settingsView.getCurrentShortcuts()]);
            if (this.phase !== 'setup') return;
            if (!keep || !this.options) {
                this.mode = options.mode;
                this.source = options.source;
            }
            this.options = options;
            this.shortcut = keys.toggleMicrophone;
        } catch { this.error = 'Could not load audio settings. Reopen Listen.'; }
    }

    setPhase({ phase, error }) {
        this.phase = phase;
        this.error = error;
        clearInterval(this.timer);
        if (phase === 'setup') this.load(Boolean(error));
        if (phase === 'connecting') {
            this.muted = false;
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
        const field = name => this.shadowRoot.querySelector('#' + name)?.value || '';
        const options = { mode: this.mode, source: this.source, model: field('model'), presetId: field('preset'), language: field('language') };
        if (this.phase !== 'setup') return;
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

    renderSetup() {
        if (!this.options) return html`<p>Loading audio settings…</p>`;
        const { realtime, presets, stt, model, presetId, language } = this.options;
        const live = this.mode === 'realtime';
        const available = live ? realtime.length : stt;
        return html`
            <header>Listen <button class="close" aria-label="Close Listen" @click=${() => api.close()}>×</button></header>
            <div class="modes">
                <button aria-pressed=${String(live)} @click=${() => this.mode = 'realtime'}>Realtime</button>
                <button aria-pressed=${String(!live)} @click=${() => this.mode = 'transcript'}>Transcript</button>
            </div>
            <div class="fields">
                ${live ? html`<label>Model<select id="model" ?disabled=${!available}>
                    ${realtime.map(m => html`<option value=${m.id} ?selected=${m.id === model}>${m.name}</option>`)}
                </select></label>` : html`<p>Speech model · ${stt || 'None'}</p>
                    <label>Language<select id="language">${Object.entries(languages).map(([id,name]) =>
                        html`<option value=${id} ?selected=${id === language}>${name}</option>`)}</select></label>`}
                <label>Audio source<select id="source" @change=${e => this.source = e.target.value}>
                    ${Object.entries(sources).map(([id,name]) => html`<option value=${id} ?selected=${id === this.source}>${name}</option>`)}
                </select></label>
                <label>Instruction<select id="preset">
                    <option value="">${live ? 'Answer questions as they come up' : 'Meeting notes'}</option>
                    ${presets.map(p => html`<option value=${p.id} ?selected=${p.id === presetId}>${p.title}</option>`)}
                </select></label>
            </div>
            <div class="row"><button @click=${() => window.api.settingsView.openPersonalizePage()}>Edit instructions ↗</button>
                <p>${this.source !== 'system' && this.shortcut ? 'Mute · ' + this.shortcut : ''}</p>
            </div>
            <p>${!available ? live ? this.options.connected ? 'No Realtime models for this key. Check access and refresh models in Settings.' : 'Connect your OpenAI API key in Settings → Providers.' : 'Set up a speech model in Settings.'
                : live ? 'OpenAI receives the selected audio and returns text. Usage may incur charges. Get permission before sharing a conversation.'
                : 'Glass saves transcripts and sends them to your model for summaries. Get permission before recording.'}</p>
            <button class="start" ?disabled=${!available} @click=${this.start}>${live ? 'Start Realtime' : 'Start transcript'}</button>
        `;
    }

    renderSession() {
        const stopped = this.phase === 'stopped';
        const live = this.mode === 'realtime';
        return html`
            <header>${live ? 'Realtime' : 'Transcript'}
                <span class="live" role="status">${stopped ? 'Stopped' : this.phase === 'connecting' ? 'Connecting…' : '● ' + this.elapsed}</span>
                <button class="stop" @click=${() => stopped ? api.close() : api.stop()}>${stopped ? 'Done' : 'Stop'}</button>
            </header>
            <p>${!stopped && this.muted ? this.source === 'both' ? 'Microphone muted · System audio on' : 'Microphone muted' : sources[this.source]}</p>
            ${live ? html`<div class="answers" aria-live="polite">
                ${this.responses.length ? this.responses.map(r => html`<article aria-busy=${String(!r.done)}>${r.text}</article>`)
                    : html`<p>${stopped ? 'No answers this session.' : 'Answers will appear here as you speak.'}</p>`}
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
            <footer>
                ${!stopped && this.source !== 'system' ? html`
                    <button class=${this.muted ? 'muted' : ''} @click=${() => api.toggleMic()}>
                        ${this.muted ? 'Unmute mic' : 'Mute mic'} ${this.shortcut}
                    </button>` : ''}
                <button ?disabled=${live && !this.responses.length} @click=${this.copy}>${this.copied ? 'Copied' : live ? 'Copy answer' : 'Copy'}</button>
            </footer>
        `;
    }

    render() {
        return html`<section>${this.error ? html`<p class="error" role="alert">${this.error}</p>` : ''}
            ${this.phase === 'setup' ? this.renderSetup() : this.renderSession()}
        </section>`;
    }
}

customElements.define('listen-view', ListenView);
