import { html, css, LitElement } from '../assets/lit-core-2.7.4.min.js';
import './stt/SttView.js';
import './summary/SummaryView.js';
import { labels, realtimeLevels, resolveEffort } from '../../features/common/ai/reasoning.js';
import { choices } from '../GlassSelect.js';
import { sourceStyles, sources as webSources } from '../webSources.js';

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
        search: {state:true},
        preview: {state:true}, displayId: {state:true}, working: {state:true},
        guide: {state:true}, guideSource: {state:true}, guideModel: {state:true}, goal: {state:true},
        showSummary: {state:true}, copied: {state:true}, elapsed: {state:true},
    };
    static styles = css`
        ${sourceStyles}
        .search {display:flex;align-items:center;gap:6px;min-height:28px;flex-shrink:0;font-size:13px}
        .search input {accent-color:var(--accent);opacity:var(--controls-strength);width:16px;height:16px;margin:0}
        .search input:focus-visible {outline:2px solid var(--focus);outline-offset:2px}
        .search small {color:var(--muted);font-size:12px;line-height:1.35}
        .screen-actions {display:flex;gap:10px;flex-wrap:wrap;align-items:center}
        .screen-actions .screen {flex:1}
        :host {display:block; color:color-mix(in srgb,light-dark(#18262d,#f6f7fa) var(--text-strength),transparent); font:14px/1.45 'Segoe UI',system-ui,sans-serif; }
        * {box-sizing:border-box;cursor:var(--glass-pointer, default)}
        section {height:100vh; display:flex; flex-direction:column; gap:12px; padding:16px; border-radius:18px;
            background:var(--overlay); border:1px solid var(--edge); overflow:auto; scrollbar-width:thin}
        section {container-type:inline-size}
        section.setup {gap:8px}
        section.setup:has(.search) {gap:6px;padding-block:10px}
        section.setup:has(.search) .fields {gap:4px}
        section.setup > * {flex-shrink:0}
        header,footer,.row {display:flex; align-items:center; justify-content:space-between; gap:10px;}
        header {font-size:17px;font-weight:600;flex-wrap:wrap}
        button {font:inherit; font-size:13px; padding:6px 10px; border-radius:9px; background:color-mix(in srgb,var(--custom-field,light-dark(#fff,#2c303e)) var(--controls-strength),transparent);
            color:var(--field-ink,inherit); border:1px solid var(--control-edge); cursor:var(--glass-pointer, default);}
        button:hover {background:var(--field-hover)}
        button[aria-pressed=true],.start {background:var(--accent-fill);color:var(--on-accent);border-color:var(--accent-fill);font-weight:600}
        button:focus-visible {outline:2px solid var(--focus);outline-offset:2px}
        button:disabled {opacity:.55;cursor:var(--glass-pointer, default)}
        .modes {display:grid;grid-template-columns:1fr 1fr;gap:6px}
        .modes.choose {grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
        .choose button {padding:7px 3px;white-space:normal;overflow-wrap:anywhere}
        .guide-goal {display:grid;gap:5px;color:var(--secondary)}
        .guide-goal input {font:inherit;color:var(--field-ink,inherit);min-width:0;background:var(--field);border:1px solid var(--control-edge);
            border-radius:9px;padding:8px 10px}
        .guide-goal input::placeholder {color:var(--field-ink,var(--placeholder))}
        .guide-goal input:focus-visible {outline:2px solid var(--focus);outline-offset:2px}
        .guide-note {color:var(--muted);font-size:13px;overflow-wrap:anywhere}
        .guide-head {display:flex;align-items:center;gap:7px;flex-wrap:wrap}
        .guide-head span:first-child {color:var(--accent-text);font-weight:600;overflow-wrap:anywhere}
        .guide-head span:last-child {color:var(--muted);font-variant-numeric:tabular-nums;font-size:12px}
        .guide-body {min-height:84px;flex:1;overflow:auto;scrollbar-width:thin;overflow-wrap:anywhere}
        .guide-body p {margin:5px 0;white-space:pre-wrap}
        .guide-body .hint {color:var(--text);font-size:16px;line-height:1.55}
        .guide-body pre {font:14px/1.5 Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;
            padding:10px 12px;border-radius:8px;color:var(--selected-text);background:var(--code);margin:8px 0}
        .guide-actions {display:flex;flex-wrap:wrap;gap:6px}
        .guide-actions button {flex:1 1 100px;min-height:34px}
        .guide-actions .primary {background:var(--accent-fill);color:var(--on-accent);font-weight:600;border-color:var(--accent-fill)}
        .guide-actions .primary:hover {background:var(--accent-hover)}
        .guide-actions kbd {font:11px system-ui;color:inherit;overflow-wrap:anywhere}
        .guide-setup {scroll-padding:12px}
        .guide-setup .start {flex-shrink:0}
        .guide-session > *:not(.guide-body) {flex-shrink:0}
        .guide-session header {display:grid;grid-template-columns:1fr auto 1fr;gap:6px}
        .guide-session header button {justify-self:end}
        .guide-session .guide-head span {overflow-wrap:anywhere;min-width:0}
        .guide-session .guide-actions:empty {display:none}
        @media (max-height:405px) {
            .guide-body {flex:none;min-height:auto;overflow:visible}
            section.guide-session {scroll-padding:12px}
        }
        @container (max-width:275px) {
            .guide-session header {display:flex}
            .modes.choose {grid-template-columns:1fr}
        }
        .fields {display:grid;gap:6px}
        glass-select {--field-columns:110px minmax(0,1fr);color:var(--secondary)}
        .inputs {display:flex;flex-wrap:wrap;gap:7px;align-items:stretch}
        .inputs button {flex:1 1 98px;padding:7px 6px}
        .inputs .system {flex-basis:145px}
        .muted:hover {background:color-mix(in srgb,#773b52 var(--controls-strength),transparent)}
        .inputs kbd {display:block;font:11px/1.5 system-ui;color:var(--muted);overflow-wrap:anywhere}
        .inputs .muted kbd {color:color-mix(in srgb,#ffd9e1 var(--text-strength),transparent)}
        .actions {display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
        .actions p {font-size:12px;overflow-wrap:anywhere}
        @container (max-width:350px) {glass-select {--field-columns:minmax(0,1fr);--field-gap:3px}}
        .error,.stop {color:var(--danger)}
        .muted {background:color-mix(in srgb,#613648 var(--controls-strength),transparent);color:color-mix(in srgb,#fff var(--text-strength),transparent);border-color:color-mix(in srgb,#9c4e6a var(--controls-strength),transparent)}
        p {margin:0;color:color-mix(in srgb,light-dark(#465865,#c0c6d6) var(--text-strength),transparent);font-size:13px}
        .start {margin-top:auto;width:100%;min-height:40px}
        .answers {flex:1;min-height:90px;overflow:auto;scrollbar-width:thin}
        article {padding:14px 0;border-top:1px solid var(--divider);white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
        article:first-child {font-size:16px}
        .live {color:var(--accent-text);font-variant-numeric:tabular-nums}
        .close {color:color-mix(in srgb,light-dark(#18262d,#f6f7fa) var(--icons-strength),transparent);font-size:18px;padding:0;width:30px;height:30px}
        .views {min-height:0;flex:1;overflow:auto}
        .screen {display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}
        .screen kbd {font:12px system-ui;color:var(--field-ink,var(--muted))}
        .inputs button:not(.muted) kbd {color:var(--field-ink,var(--muted))}
        button.stop {background:var(--well)}
        .preview {min-height:min-content;display:grid;grid-template-rows:auto minmax(96px,1fr) auto;gap:7px;flex:1 0 auto}
        .preview img {contain:size;min-width:0;min-height:0;width:100%;height:100%;object-fit:contain;background:var(--well);border-radius:8px}
        .preview button {flex:1;min-width:0;overflow-wrap:anywhere}
        .preview .row {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9em),1fr))}
        .preview p {overflow-wrap:anywhere}
        .preview .newer {font-size:12px;padding:4px 8px;grid-row:3}
        .send {background:var(--accent-fill);color:var(--on-accent);font-weight:600}
        .send:hover,.start:hover {background:var(--accent-hover)}
        .badge {color:var(--accent-text);font-size:12px;display:block;margin-bottom:3px}
        [hidden] {display:none!important}
    `;

    constructor() {
        super();
        this.phase = 'setup';
        this.responses = [];
        this.keys = {};
        this.muted = {};
        this.guideSource = 'none';
        this.search = false;
        this.goal = '';
    }

    connectedCallback() {
        super.connectedCallback();
        this.unsubscribe = api.subscribe((event, data) => {
            if (event === 'listen:state') this.setPhase(data);
            if (event === 'listen:muted') this.muted = data;
            if (event === 'listen:notice') this.error = data;
            if (event === 'listen:working') this.working = data;
            if (event === 'listen:guide') {
                this.guide = data;
                this.copied = false;
            }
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
            const reset = !keep || !this.options || this.options.local !== options.local;
            if (reset) {
                this.search = false;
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
            if (!options.realtime.some(m => m.id === this.guideModel && m.vision)) {
                this.guideModel = options.realtime.find(m => m.id === this.model && m.vision)?.id
                    || options.realtime.find(m => m.vision)?.id || '';
            }
            if (!options.presets.some(p => p.id === this.presetId)) this.presetId = '';
            this.options = options;
            this.keys = keys;
            if (reset) this.savedSetup = JSON.stringify(this.setupState());
        } catch { this.error = 'Could not load audio settings. Reopen Listen.'; }
    }

    setupState() {
        return [this.mode, this.source, this.model, this.effort, this.noiseReduction, this.presetId, this.language, this.displayId, this.search];
    }

    getReleaseState() {
        if (!this.options && !this.error) return { canRelease: false, retry: true };
        return { canRelease: this.phase === 'setup' && Boolean(this.options) && !this.error && !this.preview &&
            !this.goal && !this.working && this.savedSetup === JSON.stringify(this.setupState()) };
    }

    setPhase({ phase, error }) {
        const previous = this.phase;
        this.phase = phase;
        this.preview = null;
        this.working = '';
        this.error = error;
        this.updatingFilter = null;
        this.filterError = '';
        clearInterval(this.timer);
        if (phase === 'setup') {
            if (previous === 'stopped') {
                this.goal = '';
                this.guide = null;
                this.guideSource = 'none';
            }
            this.load(previous === 'setup' || Boolean(error));
        }
        if (phase === 'connecting') {
            this.guide = null;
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
        const guiding = this.mode === 'guide';
        const options = {
            mode: this.mode, source: guiding ? this.guideSource : this.source, model: guiding ? this.guideModel : this.model,
            presetId: guiding ? '' : this.presetId, language: this.language, goal: guiding ? this.goal : undefined,
            reasoningEffort: resolveEffort(realtimeLevels(guiding ? this.guideModel : this.model), this.effort, 'low'),
            noiseReduction: this.noiseReduction,
            local: this.options.local, displayId: this.displayId || (guiding ? this.options.primaryId : ''),
            search: this.mode === 'realtime' && !this.options.local && this.search,
        };
        this.setPhase({phase:'connecting'});
        try { await api.start(options); }
        catch { this.setPhase({ phase:'setup', error:'Could not start. Check the connection and try again.' }); }
    }

    async copy() {
        try {
            const step = this.guide?.step || this.guide?.previous;
            const text = this.mode === 'guide' ? step?.text || step?.hint
                : this.mode === 'realtime' ? this.responses[0]?.text
                : this.showSummary ? this.shadowRoot.querySelector('summary-view')?.getSummaryText()
                : this.shadowRoot.querySelector('stt-view')?.getTranscriptText();
            if (!text) return;
            await navigator.clipboard.writeText(text);
            this.copied = true;
            setTimeout(() => { this.copied = false; }, 1500);
        } catch { this.error = 'Cannot copy to clipboard.'; }
    }

    async changeFilter({ detail:value }) {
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
            this.filterError = 'Filter change not confirmed. Try again.';
        } finally {
            if (this.updatingFilter === request) this.updatingFilter = null;
        }
    }

    renderFilter() {
        return html`<glass-select id="noise" label=${this.updatingFilter ? 'Applying…' : 'Noise filter'}
            .options=${choices(filters)} .value=${this.noiseReduction} ?disabled=${!!this.updatingFilter}
            @pick=${this.changeFilter}></glass-select>
            ${this.filterError ? html`<p class="error" role="alert">${this.filterError}</p>` : ''}`;
    }

    renderGuideSetup() {
        const { local, realtime, stt, displays, primaryId } = this.options;
        const models = realtime.filter(model => model.vision);
        const audio = this.guideSource !== 'none';
        const missing = !models.length ? local ? 'Choose a local vision model in Settings → Local.'
            : 'Add an OpenAI key in Settings → Providers or choose a vision model in Settings → Local.'
            : !displays.length ? 'No display available. Check your screen permissions.'
            : local && audio && !stt ? 'Choose Screen only or install Whisper in Settings → Local.' : '';
        return html`
            <div class="fields">
                <glass-select label=${local ? 'Local model' : 'Model'} .options=${models} .value=${this.guideModel}
                    placeholder="No vision models" @pick=${e => this.guideModel = e.detail}></glass-select>
                <glass-select label="Screen" .options=${displays} .value=${this.displayId || primaryId}
                    @pick=${e => this.displayId = e.detail}></glass-select>
                <glass-select label="Audio source" .options=${choices({none:'Screen only', ...sources})}
                    .value=${this.guideSource} @pick=${e => this.guideSource = e.detail}></glass-select>
                ${local && audio ? html`<glass-select label="Language" .value=${this.language}
                    .options=${choices({auto:'Detect language', ...languages})}
                    @pick=${e => this.language = e.detail}></glass-select>` : ''}
            </div>
            <label class="guide-goal">Goal (optional)
                <input type="text" maxlength="480" autocomplete="off" placeholder="What are you trying to do?"
                    .value=${this.goal} @input=${e => this.goal = e.target.value}>
            </label>
            ${missing ? html`<p class="error" role="status">${missing}</p>` : html`
                <p class="guide-note">${local ? 'Your computer processes' : 'OpenAI receives'} screenshots${audio ? ' and audio' : ''}.
                    Up to one automatic snapshot every 2 seconds, even when hidden.${local ? '' : ' API charges apply.'}
                    ${audio ? 'Ask before listening.' : ''} Use Pause screen to pause snapshots.</p>`}
            <button class="start" ?disabled=${!!missing} @click=${this.start}>Start Live guide</button>
        `;
    }

    renderGuideSession() {
        const stopped = this.phase === 'stopped';
        const active = this.phase === 'active';
        const { state, message, step, previous, count = 0, display, highlightEnabled = true } = this.guide || {};
        const answer = step || previous;
        const paused = state === 'paused';
        const status = stopped ? 'Stopped' : !active ? 'Connecting…' : paused ? 'Screen paused'
            : state === 'ready' ? 'Screen read' : state === 'waiting' ? 'Waiting for next check' : 'Reading screen…';
        const source = this.guideSource;
        return html`
            <header>Live guide <span class="live" role="timer">${this.elapsed}</span>
                <button class=${stopped ? '' : 'stop'} @click=${() => stopped ? api.close() : api.stop()}>${stopped ? 'Done' : 'Stop'}</button>
            </header>
            <div class="guide-head"><span role="status">${status}</span>
                <span>${display || ''} · ${count} ${count === 1 ? 'snapshot' : 'snapshots'}</span>
            </div>
            ${active ? html`<p>${this.inputStatus(source)} · ${this.options.local ? 'On device' : 'OpenAI'}</p>` : ''}
            <div class="guide-body" tabindex="0" role="region" aria-label="Current step" aria-live="polite">
                ${message ? html`<p class="error" role="alert">${message}</p>` : ''}
                ${previous ? html`<span class="badge">Last step</span>` : ''}
                ${active && state === 'ready' && step && !step.box ? html`<span class="badge">Text only · No target located</span>` : ''}
                ${answer ? html`<p class="hint">${answer.hint}</p>
                    ${answer.text ? html`<pre>${answer.text}</pre>` : ''}` : message ? '' :
                    html`<p>${stopped ? 'The guide stopped before the first step was ready.' : this.goal || 'Show the task on the selected screen.'}</p>`}
                ${active && paused && source !== 'none' ? html`<p>Audio continues while the screen is paused.</p>` : ''}
            </div>
            ${active ? html`<div class="guide-actions">
                <button class="primary" @click=${() => api.screen(paused ? 'resume' : 'pause')}>${paused ? 'Resume screen' : 'Pause screen'}</button>
                <button ?disabled=${paused || state === 'reading'} @click=${() => api.screen('capture')}>Check now
                    ${this.keys.manualScreenshot ? html`<kbd>${this.keys.manualScreenshot}</kbd>` : ''}</button>
            </div>` : ''}
            <div class="guide-actions">
                ${active && !paused && (state === 'ready' && step?.box || !highlightEnabled) ? html`
                    <button aria-label=${highlightEnabled ? 'Hide highlight' : 'Show highlight'}
                        @click=${() => api.screen('highlight')}>${highlightEnabled ? 'Hide highlight' : 'Show highlight'}
                        ${this.keys.toggleHighlight ? html`<kbd>${this.keys.toggleHighlight}</kbd>` : ''}</button>` : ''}
                ${answer ? html`<button @click=${this.copy}>${this.copied ? 'Copied' : answer.text ? 'Copy text' : 'Copy step'}</button>` : ''}
            </div>
            ${active && source !== 'none' ? html`<footer class="inputs">
                ${this.inputButton('mic', 'mic', this.keys.toggleMicrophone)}
                ${this.inputButton('system', 'system audio', this.keys.toggleSystemAudio)}
            </footer>` : ''}
        `;
    }

    renderSearch() {
        if (this.options.local || !this.options.realtime.some(m => m.id === this.model && m.vision)) return '';
        const detail = 'Web search uses an extra OpenAI request with GPT-5.4 mini.';
        return html`<label class="search" title=${detail}>
            <input type="checkbox" aria-label="Search" aria-description=${detail} .checked=${this.search}
                @change=${async e => {
                    this.search = e.target.checked;
                    if (this.phase !== 'active') return;
                    try {
                        this.search = await api.setSearch(this.search) === true;
                    } catch {
                        this.error = 'Could not change web search. Restart Realtime and try again.';
                    }
                }}>
            Search
            ${this.phase === 'setup' ? html`<small>Web search costs extra.</small>` : ''}
        </label>`;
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
            <div class="modes choose" role="group" aria-label="Listen mode">
                <button aria-pressed=${String(live)} @click=${() => this.mode = 'realtime'}>Realtime</button>
                <button aria-pressed=${String(this.mode === 'guide')} @click=${() => this.mode = 'guide'}>Live guide</button>
                <button aria-pressed=${String(this.mode === 'transcript')} @click=${() => this.mode = 'transcript'}>Transcript</button>
            </div>
            ${this.mode === 'guide' ? this.renderGuideSetup() : html`
            <div class="fields">
                ${live ? html`<glass-select id="model" label=${local ? 'Local model' : 'Model'}
                    .options=${realtime} .value=${this.model} @pick=${e => this.model = e.detail}
                    placeholder=${local ? 'No local models' : this.options.connected ? 'No Realtime models' : 'Add an OpenAI key'}></glass-select>` : ''}
                ${live && !local ? html`
                <glass-select label="Reasoning effort" id="effort" .value=${selectedEffort}
                    .options=${levels.map(id => ({ id, name:labels[id] }))}
                    placeholder=${available ? 'Requires Realtime 2' : 'Select a model first'}
                    @pick=${e => this.effort = e.detail}></glass-select>` : html`<p>Speech model · ${stt || 'None'}</p>
                    <glass-select label="Language" id="language" .value=${this.language}
                        .options=${choices(local ? {auto:'Detect language', ...languages} : languages)}
                        @pick=${e => this.language = e.detail}></glass-select>`}
                <glass-select label="Audio source" id="source" .options=${choices(sources)}
                    .value=${this.source} @pick=${e => this.source = e.detail}></glass-select>
                ${live && !local ? this.renderFilter() : ''}
                ${vision && displays.length > 1 ? html`<glass-select label="Screenshot" id="display"
                    .options=${[{ id:'', name:'Primary display' }, ...displays]} .value=${this.displayId || ''}
                    @pick=${e => this.displayId = e.detail}></glass-select>` : ''}
                <glass-select label="Instruction" id="preset" .value=${this.presetId || ''}
                    .options=${[{ id:'', name:live ? 'Answer questions' : 'Meeting notes' }, ...presets.map(p => ({ id:p.id, name:p.title }))]}
                    @pick=${e => this.presetId = e.detail}></glass-select>
            </div>
            <div class="actions"><button @click=${() => window.api.settingsView.openPersonalizePage()}>Edit instructions ↗</button>
                ${live ? this.renderSearch() : ''}
                ${(!vision || local) && this.source !== 'system' && this.keys.toggleMicrophone ? html`<p>Mic · ${this.keys.toggleMicrophone}</p>` : ''}
                ${(!vision || local) && this.source !== 'mic' && this.keys.toggleSystemAudio ? html`<p>System · ${this.keys.toggleSystemAudio}</p>` : ''}
            </div>
            <p>${local ? !available ? 'Choose a local model and install Whisper in Settings → Local.'
                : live ? 'Whisper transcribes each phrase on this computer. Get permission before listening.'
                : 'Glass saves transcripts on this computer. Get permission before recording.'
                : !available ? live ? this.options.connected ? 'No Realtime models for this key. Check access and refresh models in Settings.' : 'Connect your OpenAI API key in Settings → Providers or choose Local.' : 'Set up a speech model in Settings.'
                : live ? 'OpenAI receives the selected audio and may charge for use. Ask everyone for permission before starting.'
                : 'Glass saves transcripts and sends them to your model for summaries. Get permission before recording.'}</p>
            <button class="start" ?disabled=${!available} @click=${this.start}>${live ? 'Start Realtime' : 'Start transcript'}</button>
            `}
        `;
    }

    inputButton(channel, name, key) {
        const source = this.mode === 'guide' ? this.guideSource : this.source;
        if (source !== 'both' && source !== channel) return '';
        const muted = this.muted[channel];
        const label = (muted ? 'Unmute ' : 'Mute ') + name;
        return html`<button class=${channel + (muted ? ' muted' : '')} aria-label=${label}
            @click=${() => api.toggleInput(channel)}>${label}${key ? html`<kbd>${key}</kbd>` : ''}</button>`;
    }

    inputStatus(source = this.source) {
        if (source === 'none') return 'Screen only';
        if (source === 'mic') return this.muted.mic ? 'Microphone muted' : 'Microphone on';
        if (source === 'system') return this.muted.system ? 'System audio muted' : 'System audio on';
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
        if (this.mode === 'guide') return this.renderGuideSession();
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
                ${this.responses.length ? this.responses.map(r => html`<article aria-busy=${String(!r.done)}>${r.screen ? html`<span class="badge">With screenshot</span>` : ''}${r.text}${webSources(r.sources)}</article>`)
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
                ? html`<div class="screen-actions"><button class="screen" @click=${() => api.screen('capture')}>Attach screen
                    ${this.keys.manualScreenshot ? html`<kbd>${this.keys.manualScreenshot}</kbd>` : ''}
                </button>${this.renderSearch()}</div>` : ''}
            <footer class="inputs">
                ${!stopped ? this.inputButton('mic', 'mic', this.keys.toggleMicrophone) : ''}
                ${!stopped ? this.inputButton('system', 'system audio', this.keys.toggleSystemAudio) : ''}
                <button ?disabled=${live && !this.responses.length} @click=${this.copy}>${this.copied ? 'Copied' : live ? 'Copy answer' : 'Copy'}</button>
            </footer>
        `;
    }

    render() {
        return html`<section class=${this.phase === 'setup' ? (this.mode === 'guide' ? 'setup guide-setup' : 'setup') : this.mode === 'guide' ? 'guide-session' : ''}>${this.error ? html`<p class="error" role="alert">${this.error}</p>` : ''}
            ${this.phase === 'setup' ? this.renderSetup() : this.renderSession()}
        </section>`;
    }
}

customElements.define('listen-view', ListenView);
