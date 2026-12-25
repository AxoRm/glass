import { html, css, LitElement } from './assets/lit-core-2.7.4.min.js';

export const choices = values => Object.entries(values).map(([id, name]) => ({ id, name }));

class GlassSelect extends LitElement {
    static properties = {
        label: {}, value: { attribute: false }, options: { attribute: false }, placeholder: {},
        disabled: { type: Boolean }, active: { state: true },
    };

    static styles = css`
        :host {display:grid; min-width:0; gap:var(--field-gap,6px); grid-template-columns:var(--field-columns,minmax(0,1fr));
            font:inherit; font-size:13px; align-items:center; -webkit-app-region:no-drag}
        * {box-sizing:border-box;cursor:var(--glass-pointer, default)}
        label {font-weight:var(--label-weight,inherit);overflow-wrap:anywhere}
        button {display:flex; align-items:center; justify-content:space-between; gap:10px; min-width:0; width:100%;
            min-height:var(--field-height,34px); padding:6px 11px; cursor:var(--glass-pointer, default); font:inherit; text-align:left;
            color:var(--field-ink,inherit); background:var(--field); border:1px solid var(--control-edge); border-radius:9px; overflow-wrap:anywhere}
        button::after {content:""; flex:none; width:6px; height:6px; margin:-3px 2px 0 0;
            border:solid var(--field-icon,var(--select-chevron,var(--chevron))); border-width:0 1.5px 1.5px 0; transform:rotate(45deg)}
        button[aria-expanded=true]::after {transform:rotate(225deg); margin-top:3px}
        button:hover:not(:disabled) {background:var(--field-hover)}
        button:focus-visible {outline:2px solid var(--focus); outline-offset:1px}
        button[aria-expanded=true] {border-color:var(--accent-fill)}
        button:disabled {color:var(--muted); cursor:var(--glass-pointer, default); background:var(--well)}
        [popover] {position:fixed; inset:auto; margin:0; padding:4px; background:var(--menu);
            color:var(--text); border:1px solid var(--edge); border-radius:11px; box-shadow:0 6px 20px #0006;
            overflow:auto; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:var(--thumb) transparent;
            -webkit-app-region:no-drag}
        [role=option] {display:flex; align-items:center; gap:8px; padding:7px; cursor:var(--glass-pointer, default);
            overflow-wrap:anywhere; border-radius:7px; min-height:32px}
        [role=option]::before {content:""; flex:none; width:5px; height:10px; margin:0 4px 3px 3px;
            transform:rotate(45deg); border:solid transparent; border-width:0 2px 2px 0}
        [aria-selected=true] {color:var(--accent-text); background:var(--selected)}
        [aria-selected=true]::before {border-color:var(--accent);opacity:var(--icons-strength)}
        [role=option]:hover {background:var(--hover)}
        .active {outline:1px solid var(--accent); outline-offset:-1px}
    `;

    constructor() {
        super();
        this.options = [];
        this.active = -1;
    }

    disconnectedCallback() {
        this.listeners?.abort();
        this.active = -1;
        super.disconnectedCallback();
    }

    get selected() {
        return this.options.findIndex(item => item.id === this.value);
    }

    updated(changed) {
        if (this.active < 0) return;
        const previous = changed.get('options');
        if (this.disabled || changed.has('value') || (previous && (previous.length !== this.options.length ||
            previous.some((item, i) => item.id !== this.options[i].id)))) {
            this.close();
            return;
        }
        const list = this.shadowRoot.getElementById('list');
        const row = list.children[this.active];
        if (row.offsetHeight >= list.clientHeight || row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
        else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
            list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }

    close() {
        this.shadowRoot.getElementById('list').hidePopover();
    }

    toggle(event) {
        this.listeners?.abort();
        this.search = '';
        if (event.newState === 'closed') {
            this.active = -1;
            return;
        }
        const trigger = this.shadowRoot.getElementById('trigger');
        trigger.focus({ preventScroll:true });
        const rect = trigger.getBoundingClientRect();
        const above = rect.top - 13;
        const below = innerHeight - rect.bottom - 13;
        const up = below < 180 && above > below;
        Object.assign(event.target.style, {
            left: rect.left + 'px', width: rect.width + 'px',
            top: up ? 'auto' : rect.bottom + 5 + 'px',
            bottom: up ? innerHeight - rect.top + 5 + 'px' : 'auto',
            maxHeight: Math.min(290, up ? above : below) + 'px',
        });
        this.active = Math.max(0, this.selected);
        this.listeners = new AbortController();
        const { signal } = this.listeners;
        const close = () => this.close();
        window.addEventListener('blur', close, { signal });
        window.addEventListener('glass-window-hidden', close, { signal });
        window.addEventListener('resize', close, { signal });
        document.addEventListener('visibilitychange', close, { signal });
        this.getRootNode().addEventListener('scroll', () => {
            if (trigger.getBoundingClientRect().top !== rect.top) close();
        }, { signal, capture:true });
    }

    pick(index) {
        const item = this.options[index];
        this.close();
        if (item && !this.disabled && item.id !== this.value)
            this.dispatchEvent(new CustomEvent('pick', { detail:item.id }));
    }

    keydown(e) {
        if (e.isComposing || e.ctrlKey || e.metaKey) return;
        const open = this.active >= 0;
        if (e.key === 'Tab') {
            if (open) this.close();
            return;
        }
        if (e.key === 'Escape' || (e.altKey && e.key === 'ArrowUp')) {
            if (!open) return;
            e.preventDefault();
            e.stopPropagation();
            this.close();
            return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
            if (!open) return;
            e.preventDefault();
            if (!e.repeat) this.pick(this.active);
            return;
        }
        const last = this.options.length - 1;
        const steps = { ArrowDown:1, ArrowUp:-1, PageDown:5, PageUp:-5 };
        const typing = e.key.length === 1 && !e.altKey;
        if (!typing && !Object.hasOwn(steps, e.key) && e.key !== 'Home' && e.key !== 'End') return;
        e.preventDefault();
        if (!open) this.shadowRoot.getElementById('list').showPopover();
        if (typing) {
            const letter = e.key.toLowerCase();
            const prefix = e.timeStamp - this.lastTyped < 700 ? this.search : '';
            this.search = prefix === letter ? letter : prefix + letter;
            this.lastTyped = e.timeStamp;
            const start = this.active + Number(this.search.length === 1);
            for (let i = 0; i <= last; i++) {
                const index = (start + i) % this.options.length;
                if (this.options[index].name.toLowerCase().startsWith(this.search)) {
                    this.active = index;
                    break;
                }
            }
        } else if (e.key === 'Home') this.active = 0;
        else if (e.key === 'End') this.active = last;
        else if (open && !e.altKey) this.active = Math.max(0, Math.min(last, this.active + steps[e.key]));
    }

    render() {
        const open = this.active >= 0;
        const selected = this.selected;
        const name = this.label || this.getAttribute('aria-label');
        return html`
            ${this.label ? html`<label for="trigger">${this.label}</label>` : ''}
            <button type="button" id="trigger" role="combobox" aria-label=${name}
                popovertarget="list" aria-controls="list" aria-expanded=${String(open)}
                aria-activedescendant=${open ? 'choice-' + this.active : ''}
                ?disabled=${this.disabled || !this.options.length} @keydown=${this.keydown}>
                ${this.options[selected]?.name ?? this.placeholder}
            </button>
            <div id="list" popover="auto" role="listbox" aria-label=${name} @beforetoggle=${this.toggle}>
                ${open ? this.options.map((item, i) => html`
                    <div id=${'choice-' + i} role="option" aria-selected=${String(i === selected)}
                        class=${i === this.active ? 'active' : ''} @mousedown=${e => e.preventDefault()}
                        @click=${() => this.pick(i)}>${item.name}</div>
                `) : ''}
            </div>`;
    }
}

customElements.define('glass-select', GlassSelect);
