import { html, css, LitElement } from '../assets/lit-core-2.7.4.min.js';

export class MainHeader extends LitElement {
    static properties = {
        isTogglingSession: { type: Boolean, state: true },
        shortcuts: { type: Object, state: true },
        clickThrough: { state: true },
        pointerMatch: { state: true },
        settingsOpen: { type: Boolean, state: true },
        listenSessionStatus: { type: String, state: true },
    };

    static styles = css`
        :host { display:flex; color:var(--text); font: 13px/1.45 'Segoe UI',system-ui,sans-serif; }
        .header { box-sizing:border-box; width:460px; height:47px; display:flex; align-items:center;
            padding:5px 7px; gap:4px; --glass-grip:1; -webkit-app-region:var(--glass-drag-region, drag); user-select:none; background:var(--overlay); border:1px solid var(--edge); border-radius:24px; }
        button { display:flex; align-items:center; justify-content:center; gap:6px; height:35px; min-width:35px;
            padding:0 7px; color:inherit; border:0; border-radius:18px; font:inherit; font-weight:550; background:none; cursor:var(--glass-pointer, default); --glass-grip:0; -webkit-app-region:no-drag; }
        button:hover, button[aria-expanded=true] {background:color-mix(in srgb,light-dark(#d6e5e9,#383d4b) var(--controls-strength),transparent)}
        button:focus-visible {outline:2px solid var(--focus);outline-offset:0}
        .listen-button {background:var(--raised);color:var(--field-ink,inherit);min-width:72px}
        .listen-button:not(.active) svg {color:var(--field-icon,var(--icon))}
        .listen-button:not(.active):hover {background:var(--field-hover)}
        .listen-button.active {background:color-mix(in srgb,#8c3047 var(--controls-strength),transparent);color:color-mix(in srgb,white var(--text-strength),transparent)}
        .ask-action {background:var(--accent-fill);color:var(--on-accent)}
        .ask-action:hover {background:color-mix(in srgb,var(--custom-accent-hover,light-dark(#064b3e,#cafbeb)) var(--controls-strength),transparent)}
        .ask-action,.hide {flex:1; padding:0 3px}
        .hide {flex-grow:1.07;}
        .match-cursor {flex:0 0 113px; padding:0 5px; color:var(--field-ink,inherit);background:color-mix(in srgb,var(--custom-field,light-dark(#e9eff1,#2b303d)) var(--controls-strength),transparent); font-size:12px; white-space:nowrap; gap:5px}
        .match-cursor:hover {background:var(--field-hover)}
        .match-cursor[aria-pressed=false] strong {color:var(--text)}
        .match-cursor strong {min-width:25px; padding:2px 0; border-radius:9px; font-size:11px; background:var(--badge)}
        .match-cursor[aria-pressed=true] {background:var(--accent-fill);color:var(--on-accent)}
        .match-cursor[aria-pressed=true]:hover {background:var(--accent-hover)}
        .match-cursor[aria-pressed=true] strong {background:color-mix(in srgb,#184e40 var(--controls-strength),transparent);color:color-mix(in srgb,#effff9 var(--text-strength),transparent)}
        .settings-button.passing {position:relative}
        .settings-button.passing::after {content:"";position:absolute;top:6px;right:5px;width:6px;height:6px;border-radius:50%;background:var(--warning)}
        kbd {font:11px system-ui;opacity:.8;white-space:nowrap;max-width:90px;overflow:hidden;text-overflow:ellipsis}
        .settings-button {padding:0}
        .settings-icon {display:flex}
        .loading-dots {display:flex;gap:3px}
        .loading-dots span {width:5px;height:5px;border-radius:50%;background:var(--icon)}
        .grip {width:14px;height:19px;opacity:var(--icons-strength);background:radial-gradient(circle,light-dark(#6b7d88,#9da6b6) 1.1px,transparent 1.4px) center/5px 5px;
            margin:0 2px 0 6px;flex-shrink:0}
        svg {color:var(--icon)}
        .active svg {color:white;opacity:var(--icons-strength)}
    `;

    constructor() {
        super();
        this.shortcuts = {};
        this.settingsOpen = false;
        this.onSettingsVisibility = (_, visible) => { this.settingsOpen = visible; };
        this.isVisible = true;
        this.isTogglingSession = false;
        this.listenSessionStatus = 'beforeSession';
        this.animationEndTimer = null;
    }

    _getListenButtonText(status) {
        switch (status) {
            case 'beforeSession': return 'Listen';
            case 'configuring': return 'Close';
            case 'inSession'   : return 'Stop';
            case 'afterSession': return 'Done';
            default            : return 'Listen';
        }
    }

    connectedCallback() {
        super.connectedCallback();

        if (window.api) {

            this._sessionStateTextListener = (event, { success, state }) => {
                if (state) {
                    this.listenSessionStatus = state;
                } else if (success) {
                    this.listenSessionStatus = ({
                        beforeSession: 'inSession',
                        inSession: 'afterSession',
                        afterSession: 'beforeSession',
                    })[this.listenSessionStatus] || 'beforeSession';
                } else {
                    this.listenSessionStatus = 'beforeSession';
                }
                this.isTogglingSession = false;
            };
            this.stopClickThrough = window.api.clickThrough.subscribe(state => { this.clickThrough = state; });
            this.stopPointerMatch = window.api.settingsView.onPointerMatch(state => { this.pointerMatch = state; });
            window.api.mainHeader.onSettingsVisibility(this.onSettingsVisibility);
            window.api.mainHeader.onListenChangeSessionResult(this._sessionStateTextListener);

            this._shortcutListener = (event, keybinds) => {
                console.log('[MainHeader] Received updated shortcuts:', keybinds);
                this.shortcuts = keybinds;
            };
            window.api.mainHeader.onShortcutsUpdated(this._shortcutListener);
            window.api.settingsView.getCurrentShortcuts().then(keys => { this.shortcuts = keys; });
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.stopClickThrough?.();
        this.stopPointerMatch?.();
        
        if (this.animationEndTimer) {
            clearTimeout(this.animationEndTimer);
            this.animationEndTimer = null;
        }
        
        if (window.api) {
            window.api.mainHeader.removeOnSettingsVisibility(this.onSettingsVisibility);
            if (this._sessionStateTextListener) {
                window.api.mainHeader.removeOnListenChangeSessionResult(this._sessionStateTextListener);
            }
            if (this._shortcutListener) {
                window.api.mainHeader.removeOnShortcutsUpdated(this._shortcutListener);
            }
        }
    }

    showSettingsWindow(element) {
        if (window.api) {
            console.log(`[MainHeader] showSettingsWindow called at ${Date.now()}`);
                window.api.mainHeader.showSettingsWindow();

        }
    }

    hideSettingsWindow() {
        if (window.api) {
            console.log(`[MainHeader] hideSettingsWindow called at ${Date.now()}`);
            window.api.mainHeader.hideSettingsWindow();
        }
    }

    async _handleListenClick() {
        if (this.isTogglingSession) {
            return;
        }

        this.isTogglingSession = true;

        try {
            const listenButtonText = this._getListenButtonText(this.listenSessionStatus);
            if (window.api) {
                await window.api.mainHeader.sendListenButtonClick(listenButtonText);
            }
        } catch (error) {
            console.error('IPC invoke for session change failed:', error);
            this.isTogglingSession = false;
        }
    }

    async _handleAskClick() {

        try {
            if (window.api) {
                await window.api.mainHeader.sendAskButtonClick();
            }
        } catch (error) {
            console.error('IPC invoke for ask button failed:', error);
        }
    }

    async _handleToggleAllWindowsVisibility() {

        try {
            if (window.api) {
                await window.api.mainHeader.sendToggleAllWindowsVisibility();
            }
        } catch (error) {
            console.error('IPC invoke for all windows visibility button failed:', error);
        }
    }


    render() {
        const listenButtonText = this._getListenButtonText(this.listenSessionStatus);
    
        const buttonClasses = {
            active: listenButtonText === 'Stop',
            done: listenButtonText === 'Done',
        };
        const showStopIcon = listenButtonText === 'Stop' || listenButtonText === 'Done';
        const matched = !!this.pointerMatch?.enabled;
        const passing = !!this.clickThrough?.enabled;

        return html`
            <div class="header">
                <span class="grip" role="img" aria-label="Drag to move"></span>
                <button 
                    class="listen-button ${Object.keys(buttonClasses).filter(k => buttonClasses[k]).join(' ')}"
                    @click=${this._handleListenClick}
                    ?disabled=${this.isTogglingSession}
                >
                    ${this.isTogglingSession
                        ? html`
                            <div class="loading-dots">
                                <span></span><span></span><span></span>
                            </div>
                        `
                        : html`
                            <div class="action-text">
                                <div class="action-text-content">${listenButtonText}</div>
                            </div>
                            <div class="listen-icon">
                                ${showStopIcon
                                    ? html`
                                        <svg width="9" height="9" viewBox="0 0 9 9" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <rect width="9" height="9" rx="1" fill="currentColor"/>
                                        </svg>
                                    `
                                    : html`
                                        <svg width="12" height="11" viewBox="0 0 12 11" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M1.69922 2.7515C1.69922 2.37153 2.00725 2.0635 2.38722 2.0635H2.73122C3.11119 2.0635 3.41922 2.37153 3.41922 2.7515V8.2555C3.41922 8.63547 3.11119 8.9435 2.73122 8.9435H2.38722C2.00725 8.9435 1.69922 8.63547 1.69922 8.2555V2.7515Z" fill="currentColor"/>
                                            <path d="M5.13922 1.3755C5.13922 0.995528 5.44725 0.6875 5.82722 0.6875H6.17122C6.55119 0.6875 6.85922 0.995528 6.85922 1.3755V9.6315C6.85922 10.0115 6.55119 10.3195 6.17122 10.3195H5.82722C5.44725 10.3195 5.13922 10.0115 5.13922 9.6315V1.3755Z" fill="currentColor"/>
                                            <path d="M8.57922 3.0955C8.57922 2.71553 8.88725 2.4075 9.26722 2.4075H9.61122C9.99119 2.4075 10.2992 2.71553 10.2992 3.0955V7.9115C10.2992 8.29147 9.99119 8.5995 9.61122 8.5995H9.26722C8.88725 8.5995 8.57922 8.29147 8.57922 7.9115V3.0955Z" fill="currentColor"/>
                                        </svg>
                                    `}
                            </div>
                        `}
                </button>

                <button class="ask-action" @click=${this._handleAskClick}>
                    Ask <kbd>${this.shortcuts.nextStep}</kbd>
                </button>
                <button class="hide" @click=${this._handleToggleAllWindowsVisibility}>
                    Hide <kbd>${this.shortcuts.toggleVisibility}</kbd>
                </button>
                ${this.pointerMatch?.available ? html`
                    <button class="match-cursor" aria-label="Match cursor" aria-pressed=${String(matched)}
                        aria-description="Use the cursor of the app below Glass."
                        @click=${() => window.api.settingsView.setPointerMatch(!matched)}>
                        Match cursor <strong>${matched ? 'On' : 'Off'}</strong>
                    </button>` : ''}
                <button class="settings-button ${passing ? 'passing' : ''}" aria-label="Settings"
                    aria-description=${passing ? 'Pass clicks is on. Turn it off in Controls to use Ask and Listen.' : ''}
                    aria-expanded=${String(this.settingsOpen)} @click=${this.showSettingsWindow}>
                    <div class="settings-icon">
                        <svg width="16" height="17" viewBox="0 0 16 17" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M8.0013 3.16406C7.82449 3.16406 7.65492 3.2343 7.5299 3.35932C7.40487 3.48435 7.33464 3.65392 7.33464 3.83073C7.33464 4.00754 7.40487 4.17711 7.5299 4.30213C7.65492 4.42716 7.82449 4.4974 8.0013 4.4974C8.17811 4.4974 8.34768 4.42716 8.47271 4.30213C8.59773 4.17711 8.66797 4.00754 8.66797 3.83073C8.66797 3.65392 8.59773 3.48435 8.47271 3.35932C8.34768 3.2343 8.17811 3.16406 8.0013 3.16406ZM8.0013 7.83073C7.82449 7.83073 7.65492 7.90097 7.5299 8.02599C7.40487 8.15102 7.33464 8.32058 7.33464 8.4974C7.33464 8.67421 7.40487 8.84378 7.5299 8.9688C7.65492 9.09382 7.82449 9.16406 8.0013 9.16406C8.17811 9.16406 8.34768 9.09382 8.47271 8.9688C8.59773 8.84378 8.66797 8.67421 8.66797 8.4974C8.66797 8.32058 8.59773 8.15102 8.47271 8.02599C8.34768 7.90097 8.17811 7.83073 8.0013 7.83073ZM8.0013 12.4974C7.82449 12.4974 7.65492 12.5676 7.5299 12.6927C7.40487 12.8177 7.33464 12.9873 7.33464 13.1641C7.33464 13.3409 7.40487 13.5104 7.5299 13.6355C7.65492 13.7605 7.82449 13.8307 8.0013 13.8307C8.17811 13.8307 8.34768 13.7605 8.47271 13.6355C8.59773 13.5104 8.66797 13.3409 8.66797 13.1641C8.66797 12.9873 8.59773 12.8177 8.47271 12.6927C8.34768 12.5676 8.17811 12.4974 8.0013 12.4974Z" fill="currentColor" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </div>
                </button>
            </div>
        `;
    }
}

customElements.define('main-header', MainHeader);
