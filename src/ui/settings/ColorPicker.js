import { css, html, LitElement } from '../assets/lit-core-2.7.4.min.js';

function hsv(color, fallback = 0) {
    const [r, g, b] = [1,3,5].map(i => parseInt(color.slice(i, i + 2), 16) / 255);
    const v = Math.max(r, g, b);
    const d = v - Math.min(r, g, b);
    const sector = !d ? 0 : v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d;
    return { h: d ? (sector * 60 + 360) % 360 : fallback, s: v ? d / v : 0, v };
}

function hex({ h, s, v }) {
    return '#' + [5,3,1].map(n => {
        const k = (n + h / 60) % 6;
        return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0');
    }).join('');
}

const labels = { accent: 'Accent', field: 'Buttons & fields' };
const clamp = n => Math.min(1, Math.max(0, n));

class ColorPicker extends LitElement {
    static properties = {
        theme: {}, colors: { attribute:false }, defaults: { attribute:false },
        target: { state:true }, value: { state:true },
    };

    static styles = css`
        :host {display:block;container-type:inline-size;margin:0 0 12px;color:var(--base-text)}
        * {box-sizing:border-box;cursor:var(--glass-pointer,default)}
        .heading,button,.choice {display:flex;align-items:center;gap:8px}
        .heading {justify-content:space-between;flex-wrap:wrap;margin-bottom:6px}
        h2 {font:700 14px/1.45 'Segoe UI',system-ui,sans-serif;margin:0}
        button,input {font:inherit;color:inherit;border:1px solid var(--base-edge);border-radius:9px;
            padding:7px 10px;background:var(--base-field);min-width:0}
        button {font-weight:550;min-height:36px;text-align:left;overflow-wrap:anywhere}
        button:hover:enabled {background:var(--base-hover)}
        :focus-visible {outline:2px solid var(--focus);outline-offset:2px}
        button.clear {padding:3px 7px;min-height:28px;border:none;background:transparent;color:var(--accent);font-size:12px}
        button:disabled {opacity:.55}
        .choice {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9em),1fr))}
        .choice button[aria-expanded=true] {border-color:var(--selected-border);background:var(--base-selected);color:var(--base-selected-text)}
        .dot {width:17px;height:17px;flex-shrink:0;border-radius:50%;box-shadow:0 0 0 1px var(--base-edge)}
        .choice button::after {content:"";width:6px;height:6px;flex:none;border:solid currentColor;
            border-width:0 1.5px 1.5px 0;transform:rotate(45deg);margin:0 2px 3px auto}
        .choice button[aria-expanded=true]::after {transform:rotate(225deg);margin-block:3px 0}
        .editor {display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:center;
            gap:14px;background:var(--base-surface);border:1px solid var(--base-edge);border-radius:12px;
            margin-top:8px;padding:10px;scroll-margin:2px}
        .square {position:relative;width:100%;aspect-ratio:1;border-radius:7px;touch-action:none;user-select:none;
            background:linear-gradient(transparent,#000),linear-gradient(to right,#fff,transparent),hsl(var(--h) 100% 50%);
            box-shadow:inset 0 0 0 1px #80808070;cursor:var(--glass-pointer,crosshair)}
        .mark {position:absolute;width:13px;height:13px;border:2px solid #fff;box-shadow:0 0 0 1px #000b,0 1px 4px #0008;
            border-radius:50%;transform:translate(-50%,-50%);pointer-events:none}
        .side {display:grid;gap:8px;align-content:center;min-width:0}
        label {display:grid;gap:2px;min-width:0;font:550 12px/1.4 system-ui}
        input[type=range] {appearance:none;height:24px;width:100%;padding:0;margin:0;border:none;background:none}
        input::-webkit-slider-runnable-track {height:12px;border-radius:8px;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)}
        input::-webkit-slider-thumb {appearance:none;border:2px solid white;box-shadow:0 0 0 1px #172332;
            width:11px;height:18px;border-radius:4px;background:transparent;margin-top:-3px}
        input[type=text] {width:100%;font:13px/1.35 Consolas,monospace;letter-spacing:.04em;user-select:text;cursor:var(--glass-pointer,text)}
        input:invalid {border-color:light-dark(#a7233d,#ffb6bd)}
        .sample {display:flex;gap:5px;font:550 12px system-ui;flex-wrap:wrap;user-select:none}
        .sample span {border-radius:7px;text-align:center;padding:6px 5px;flex:1;background:var(--field);color:var(--field-ink,var(--text))}
        .sample span:last-child {color:var(--on-accent);background:var(--accent-fill)}
        @container (max-width:17em) {
            .editor {grid-template-columns:1fr;gap:9px}
            .square {max-width:160px;justify-self:center}
        }
    `;

    willUpdate(changes) {
        if (changes.has('theme')) this.target = null;
        if (this.target && changes.has('colors') && hex(this.value) !== this.current(this.target)) {
            this.value = hsv(this.current(this.target));
        }
    }

    current(key) {
        return this.colors[this.theme][key] || this.defaults[this.theme][key];
    }

    async choose(key) {
        this.target = key === this.target ? null : key;
        if (!this.target) return;
        this.value = hsv(this.current(key));
        await this.updateComplete;
        this.shadowRoot.querySelector('.editor')?.scrollIntoView({block:'nearest'});
    }

    edit(patch, commit) {
        this.value = { ...this.value, ...patch };
        const pair = { ...this.colors[this.theme], [this.target]:hex(this.value) };
        this.change(pair, commit);
    }

    change(pair, commit) {
        const colors = { ...this.colors, [this.theme]:pair };
        this.dispatchEvent(new CustomEvent('color-change', { detail:{ colors, commit } }));
    }

    point(e, commit = false) {
        const el = e.currentTarget;
        if (!el.hasPointerCapture(e.pointerId)) return;
        const rect = el.getBoundingClientRect();
        this.edit({ s:clamp((e.clientX - rect.x) / rect.width), v:clamp(1 - (e.clientY - rect.y) / rect.height) }, commit);
    }

    key(e) {
        const { s, v } = this.value;
        const step = e.shiftKey ? .1 : .01;
        const keys = { ArrowRight:{ s:clamp(s + step) }, ArrowLeft:{ s:clamp(s - step) },
            ArrowUp:{ v:clamp(v + step) }, ArrowDown:{ v:clamp(v - step) }, Home:{s:0}, End:{s:1} };
        if (!Object.hasOwn(keys, e.key)) return;
        e.preventDefault();
        this.edit(keys[e.key], true);
    }

    applyHex(input) {
        const code = input.value.trim().replace(/^#/, '').toLowerCase();
        if (/^[0-9a-f]{6}$/.test(code)) this.edit(hsv('#' + code, this.value.h), true);
        input.value = hex(this.value).toUpperCase();
    }

    editor() {
        const { h, s, v } = this.value;
        return html`<div class="editor" @keydown=${e => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            this.shadowRoot.querySelector('[aria-expanded=true]')?.focus();
            this.target = null;
        }}>
            <div class="square" tabindex="0" role="slider" aria-label="Saturation and brightness"
                aria-valuenow=${Math.round(s * 100)} aria-valuetext=${Math.round(s * 100) + '% saturation, ' + Math.round(v * 100) + '% brightness'}
                aria-description="Left and right change saturation. Up and down change brightness."
                style=${'--h:' + h} @keydown=${this.key}
                @pointerdown=${e => {
                    if (!e.isPrimary || e.button !== 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    this.point(e);
                }}
                @pointermove=${e => this.point(e)}
                @pointerup=${e => this.point(e, true)}
                @pointercancel=${() => this.edit({}, true)}>
                <span class="mark" style=${'left:' + s * 100 + '%;top:' + (1 - v) * 100 + '%'}></span>
            </div>
            <div class="side">
                <label>Hue<input type="range" min="0" max="359" .value=${String(Math.round(h))}
                    @input=${e => this.edit({h:e.target.valueAsNumber}, false)}
                    @change=${e => this.edit({h:e.target.valueAsNumber}, true)}></label>
                <label>Hex<input type="text" spellcheck="false" maxlength="7" pattern="#?[0-9a-fA-F]{6}"
                    .value=${hex(this.value).toUpperCase()} @change=${e => this.applyHex(e.target)}
                    @keydown=${e => {
                        if (e.key === 'Enter') this.applyHex(e.target);
                        if (e.key === 'Escape') e.target.value = hex(this.value).toUpperCase();
                    }}></label>
                <div class="sample" aria-hidden="true"><span>Field</span><span>Ask</span></div>
            </div>
        </div>`;
    }

    render() {
        return html`<div class="heading"><h2>Colors</h2>
            <button type="button" class="clear" aria-label="Reset colors" ?disabled=${!Object.keys(this.colors[this.theme]).length}
                @click=${() => {this.target = null; this.change({}, true);}}>Reset</button>
        </div>
        <div class="choice">${Object.entries(labels).map(([key, name]) => html`
            <button type="button" aria-expanded=${String(this.target === key)} @click=${() => this.choose(key)}>
                <span class="dot" style=${'background:' + (this.target === key ? hex(this.value) : this.current(key))}></span>${name}
            </button>`)}
        </div>
        ${this.target ? this.editor() : ''}`;
    }
}

customElements.define('glass-color-picker', ColorPicker);
