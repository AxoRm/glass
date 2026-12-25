const { globalShortcut, screen } = require('electron');
const shortcutsRepository = require('./repositories');
const ShortcutPress = require('./shortcutPress');
const internalBridge = require('../../bridge/internalBridge');
const askService = require('../ask/askService');
const listenService = require('../listen/listenService');


class ShortcutsService {
    constructor() {
        this.lastVisibleWindows = new Set(['header']);
        this.clickThrough = false;
        this.unavailableShortcut = '';
        this.windowPool = null;
        this.allWindowVisibility = true;
        this.visibilityPress = new ShortcutPress();
        this.highlightPress = new ShortcutPress();
    }

    initialize(windowPool) {
        this.windowPool = windowPool;
        internalBridge.on('listen:active', (active, source) => {
            this.activeAudioSource = active ? source : null;
            this.registerShortcuts();
        });
        internalBridge.on('reregister-shortcuts', () => {
            console.log('[ShortcutsService] Reregistering shortcuts due to header state change.');
            this.registerShortcuts();
        });
        console.log('[ShortcutsService] Initialized with dependencies and event listener.');
    }

    async openShortcutSettingsWindow () {
        const keybinds = await this.loadKeybinds();
        const shortcutWin = await require('../../window/windowManager').ensureFeatureWindow('shortcut-settings');
        if (!shortcutWin) return { success: false, error: 'Could not open shortcuts. Try again.' };
        shortcutWin.webContents.send('shortcut:loadShortcuts', keybinds);

        globalShortcut.unregisterAll();
        internalBridge.emit('window:requestVisibility', { name: 'shortcut-settings', visible: true });
        console.log('[ShortcutsService] Shortcut settings window opened.');
        return { success: true };
    }

    async closeShortcutSettingsWindow () {
        await this.registerShortcuts();
        internalBridge.emit('window:requestVisibility', { name: 'shortcut-settings', visible: false });
        console.log('[ShortcutsService] Shortcut settings window closed.');
        return { success: true };
    }

    async handleSaveShortcuts(newKeybinds) {
        try {
            await this.saveKeybinds(newKeybinds);
            await this.closeShortcutSettingsWindow();
            return { success: true };
        } catch (error) {
            console.error("Failed to save shortcuts:", error);
            await this.closeShortcutSettingsWindow();
            return { success: false, error: error.message };
        }
    }

    async handleRestoreDefaults() {
        const defaults = this.getDefaultKeybinds();
        return defaults;
    }

    getDefaultKeybinds() {
        const isMac = process.platform === 'darwin';
        return {
            moveUp: isMac ? 'Cmd+Alt+Up' : 'Ctrl+Alt+Up',
            moveDown: isMac ? 'Cmd+Alt+Down' : 'Ctrl+Alt+Down',
            moveLeft: isMac ? 'Cmd+Alt+Left' : 'Ctrl+Alt+Left',
            moveRight: isMac ? 'Cmd+Alt+Right' : 'Ctrl+Alt+Right',
            toggleVisibility: isMac ? 'Cmd+Alt+H' : 'Ctrl+Alt+H',
            toggleClickThrough: isMac ? 'Cmd+Alt+C' : 'Ctrl+Alt+C',
            nextStep: isMac ? 'Cmd+Alt+A' : 'Ctrl+Alt+A',
            toggleMicrophone: isMac ? 'Cmd+Alt+V' : 'Ctrl+Alt+V',
            toggleSystemAudio: isMac ? 'Cmd+Alt+N' : 'Ctrl+Alt+N',
            toggleListen: isMac ? 'Cmd+Alt+L' : 'Ctrl+Alt+L',
            toggleSettings: isMac ? 'Cmd+Alt+S' : 'Ctrl+Alt+S',
            closeExtraWindows: isMac ? 'Cmd+Alt+M' : 'Ctrl+Alt+M',
            manualScreenshot: isMac ? 'Cmd+Alt+X' : 'Ctrl+Alt+X',
            toggleHighlight: isMac ? 'Cmd+Alt+G' : 'Ctrl+Alt+G',
            previousResponse: isMac ? 'Cmd+Alt+[' : 'Ctrl+Alt+[',
            nextResponse: isMac ? 'Cmd+Alt+]' : 'Ctrl+Alt+]',
            scrollUp: isMac ? 'Cmd+Alt+K' : 'Ctrl+Alt+K',
            scrollDown: isMac ? 'Cmd+Alt+J' : 'Ctrl+Alt+J',
        };
    }

    getLegacyDefaultKeybinds() {
        const isMac = process.platform === 'darwin';
        return {
            moveUp: isMac ? 'Cmd+Up' : 'Ctrl+Up',
            moveDown: isMac ? 'Cmd+Down' : 'Ctrl+Down',
            moveLeft: isMac ? 'Cmd+Left' : 'Ctrl+Left',
            moveRight: isMac ? 'Cmd+Right' : 'Ctrl+Right',
            toggleVisibility: isMac ? 'Cmd+\\' : 'Ctrl+\\',
            toggleClickThrough: isMac ? 'Cmd+M' : 'Ctrl+M',
            nextStep: isMac ? 'Cmd+Enter' : 'Ctrl+Enter',
            manualScreenshot: isMac ? 'Cmd+Shift+S' : 'Ctrl+Shift+S',
            previousResponse: isMac ? 'Cmd+[' : 'Ctrl+[',
            nextResponse: isMac ? 'Cmd+]' : 'Ctrl+]',
            scrollUp: isMac ? 'Cmd+Shift+Up' : 'Ctrl+Shift+Up',
            scrollDown: isMac ? 'Cmd+Shift+Down' : 'Ctrl+Shift+Down',
        };
    }

    async loadKeybinds() {
        let keybindsArray = await shortcutsRepository.getAllKeybinds();

        if (!keybindsArray || keybindsArray.length === 0) {
            console.log(`[Shortcuts] No keybinds found. Loading defaults.`);
            const defaults = this.getDefaultKeybinds();
            await this.saveKeybinds(defaults); 
            return defaults;
        }

        const keybinds = {};
        keybindsArray.forEach(k => {
            keybinds[k.action] = k.accelerator;
        });

        const defaults = this.getDefaultKeybinds();
        const legacyDefaults = this.getLegacyDefaultKeybinds();
        let needsUpdate = false;
        for (const action in defaults) {
            if (!Object.hasOwn(keybinds, action)) {
                keybinds[action] = Object.values(keybinds).includes(defaults[action]) ? '' : defaults[action];
                needsUpdate = true;
                continue;
            }
            if (keybinds[action] === legacyDefaults[action]) {
                keybinds[action] = defaults[action];
                needsUpdate = true;
            }
            if (
                action === 'toggleVisibility' &&
                (
                    keybinds[action] === 'Ctrl+Alt+Shift+H' ||
                    keybinds[action] === 'Cmd+Alt+Shift+H'
                )
            ) {
                keybinds[action] = defaults[action];
                needsUpdate = true;
            }
        }

        if (needsUpdate) {
            console.log('[Shortcuts] Updating missing keybinds with defaults.');
            await this.saveKeybinds(keybinds);
        }

        return keybinds;
    }

    async saveKeybinds(newKeybinds) {
        const keybindsToSave = [];
        for (const action in newKeybinds) {
            if (Object.prototype.hasOwnProperty.call(newKeybinds, action)) {
                keybindsToSave.push({
                    action: action,
                    accelerator: newKeybinds[action],
                });
            }
        }
        await shortcutsRepository.upsertKeybinds(keybindsToSave);
        console.log(`[Shortcuts] Saved keybinds.`);
    }

    async toggleVisibilityShortcut(accelerator) {
        if (this.visibilityPress.accept(accelerator)) await this.toggleAllWindowsVisibility();
    }

    async askShortcut() {
        const now = performance.now();
        const repeated = now - this.lastAskKey < 400;
        this.lastAskKey = now;
        if (repeated || this.windowPool?.get('header')?.currentHeaderState !== 'main') return;
        if (this.allWindowVisibility) return askService.toggleAskButton(true);
        if (askService.state.isLoading || askService.state.isStreaming || this.backgroundRequest) return;
        this.backgroundRequest = true;
        try {
            return await askService.sendMessage('', [], true, { backgroundAsk: true });
        } finally {
            this.backgroundRequest = false;
        }
    }

    async toggleAllWindowsVisibility(target = !this.allWindowVisibility) {
        this.allWindowVisibility = target;
        internalBridge.emit('window:requestToggleAllWindowsVisibility', { targetVisibility: target });
        await this.registerShortcuts();
    }

    getClickThrough() {
        return { enabled: this.clickThrough, unavailable: this.unavailableShortcut };
    }

    sendClickThrough() {
        for (const name of ['header', 'settings']) {
            const win = this.windowPool?.get(name);
            if (win && !win.isDestroyed()) win.webContents.send('click-through-changed', this.getClickThrough());
        }
    }

    applyClickThrough(name) {
        if (name !== 'ask' && name !== 'listen') return;
        const win = this.windowPool?.get(name);
        if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(this.clickThrough);
    }

    setClickThrough(enabled) {
        if (typeof enabled !== 'boolean') return this.getClickThrough();
        this.clickThrough = enabled;
        this.applyClickThrough('ask');
        this.applyClickThrough('listen');
        this.sendClickThrough();
        return this.getClickThrough();
    }

    toggleClickThrough() {
        return this.setClickThrough(!this.clickThrough);
    }

    _scrollWindow(win, direction) {
        if (!win || win.isDestroyed() || !win.isVisible()) return false;
        const delta = direction === 'up' ? -120 : 120;
        const script = `
            (() => {
                const delta = ${delta};
                const canScroll = (el) => {
                    if (!el || !(el instanceof Element)) return false;
                    const style = window.getComputedStyle(el);
                    const overflow = style.overflowY || '';
                    return /(auto|scroll)/.test(overflow) && el.scrollHeight > el.clientHeight + 2;
                };
                const active = document.activeElement;
                const nodes = [active, ...document.querySelectorAll('*')].filter(Boolean);
                const target = nodes.find(canScroll) || document.scrollingElement || document.documentElement || document.body;
                if (!target) return false;
                target.scrollTop = (target.scrollTop || 0) + delta;
                return true;
            })();
        `;

        win.webContents.executeJavaScript(script, true).catch(() => {});
        return true;
    }

    _scrollVisibleWindows(direction) {
        const preferredOrder = ['ask', 'settings', 'listen', 'shortcut-settings'];
        for (const name of preferredOrder) {
            const win = this.windowPool.get(name);
            if (this._scrollWindow(win, direction)) {
                if (name === 'ask') {
                    const channel = direction === 'up' ? 'scroll-response-up' : 'scroll-response-down';
                    win.webContents.send(channel);
                }
                return;
            }
        }
    }

    _toggleSettingsWindow() {
        const settingsWindow = this.windowPool.get('settings');
        const shouldShow = !settingsWindow?.requestedVisible;
        internalBridge.emit('window:requestVisibility', { name: 'settings', visible: shouldShow });
    }

    _closeExtraWindowsToMainMenu() {
        const header = this.windowPool.get('header');
        if (listenService.isSessionActive()) listenService.closeSession();
        if (header && !header.isDestroyed() && !header.isVisible()) {
            header.show();
        }

        const extras = ['listen', 'ask', 'settings', 'shortcut-settings'];
        extras.forEach((name) => {
            internalBridge.emit('window:requestVisibility', { name, visible: false });
        });

        this.allWindowVisibility = true;
    }

    async _toggleListenSession() {
        const listenWindow = this.windowPool.get('listen');
        const isActive = listenService.isSessionActive();
        const isListenVisible = Boolean(listenWindow && !listenWindow.isDestroyed() && listenWindow.isVisible());

        const listenButtonText = isActive ? 'Stop' : (isListenVisible && listenService.completed ? 'Done' : 'Listen');
        await listenService.handleListenRequest(listenButtonText);
    }

    async registerShortcuts(registerOnlyToggleVisibility = false) {
        if (!this.windowPool) {
            console.error('[Shortcuts] Service not initialized. Cannot register shortcuts.');
            return;
        }
        const keybinds = await this.loadKeybinds();
        globalShortcut.unregisterAll();
        
        const header = this.windowPool.get('header');

        const sendToRenderer = (channel, ...args) => {
            this.windowPool.forEach(win => {
                if (win && !win.isDestroyed()) {
                    try {
                        win.webContents.send(channel, ...args);
                    } catch (e) {
                        // Ignore errors for destroyed windows
                    }
                }
            });
        };
        
        sendToRenderer('shortcuts-updated', keybinds);

        const registerToggleVisibilityWithAliases = () => {
            const isMac = process.platform === 'darwin';
            const aliases = [
                keybinds.toggleVisibility,
                isMac ? 'Cmd+\\' : 'Ctrl+\\',
                'CommandOrControl+\\',
            ];
            const registered = new Set();
            for (const alias of aliases) {
                const accelerator = this._normalizeAccelerator(alias);
                if (!accelerator || registered.has(accelerator)) continue;
                registered.add(accelerator);
                this._registerShortcutSafe(
                    accelerator,
                    () => this.toggleVisibilityShortcut(accelerator),
                    `toggleVisibility alias (${accelerator})`
                );
            }
        };

        for (const [action, channel, name] of [['toggleMicrophone', 'mic', 'Microphone'], ['toggleSystemAudio', 'system', 'System audio']]) {
            if (!keybinds[action] || (this.activeAudioSource !== 'both' && this.activeAudioSource !== channel)) continue;
            const ok = this._registerShortcutSafe(this._normalizeAccelerator(keybinds[action]), () => listenService.toggleInput(channel), action);
            if (!ok) sendToRenderer('listen:notice', name + ' shortcut unavailable. Choose a different shortcut in Settings.');
        }
        if (!registerOnlyToggleVisibility && listenService.active?.guide && keybinds.toggleHighlight) {
            const accelerator = this._normalizeAccelerator(keybinds.toggleHighlight);
            const ok = this._registerShortcutSafe(accelerator, () => {
                if (this.highlightPress.accept(accelerator)) return listenService.screen('highlight');
            }, 'toggleHighlight');
            if (!ok) sendToRenderer('listen:notice', 'Highlight shortcut unavailable. Choose a different one in Settings.');
        }
        if (registerOnlyToggleVisibility || !this.allWindowVisibility) {
            registerToggleVisibilityWithAliases();
            if (!registerOnlyToggleVisibility && header?.currentHeaderState === 'main' && keybinds.nextStep) {
                this._registerShortcutSafe(this._normalizeAccelerator(keybinds.nextStep), () => this.askShortcut(), 'nextStep');
            }
            return;
        }

        // --- Hardcoded shortcuts ---
        const isMac = process.platform === 'darwin';
        const modifier = isMac ? 'Cmd' : 'Ctrl';
        
        // Monitor switching
        const displays = screen.getAllDisplays();
        if (displays.length > 1) {
            displays.forEach((display, index) => {
                const key = `${modifier}+Shift+${index + 1}`;
                globalShortcut.register(key, () => internalBridge.emit('window:moveToDisplay', { displayId: display.id }));
            });
        }

        // --- User-configurable shortcuts ---
        if (header?.currentHeaderState !== 'main') {
            registerToggleVisibilityWithAliases();
            console.log('[Shortcuts] ApiKeyHeader is active, only toggleVisibility shortcut is registered.');
            return;
        }

        registerToggleVisibilityWithAliases();

        const clickKey = this._normalizeAccelerator(keybinds.toggleClickThrough);
        const registered = clickKey && this._registerShortcutSafe(clickKey, () => this.toggleClickThrough(), 'toggleClickThrough');
        this.unavailableShortcut = clickKey && !registered ? clickKey : '';
        this.sendClickThrough();

        for (const action in keybinds) {
            if (['toggleVisibility', 'toggleClickThrough', 'toggleMicrophone', 'toggleSystemAudio', 'toggleHighlight'].includes(action)) continue;
            const accelerator = this._normalizeAccelerator(keybinds[action]);
            if (!accelerator) continue;

            let callback;
            switch(action) {
                case 'nextStep':
                    callback = () => this.askShortcut();
                    break;
                case 'scrollUp':
                    callback = () => this._scrollVisibleWindows('up');
                    break;
                case 'scrollDown':
                    callback = () => this._scrollVisibleWindows('down');
                    break;
                case 'moveUp':
                    callback = () => { if (header && header.isVisible()) internalBridge.emit('window:moveStep', { direction: 'up' }); };
                    break;
                case 'moveDown':
                    callback = () => { if (header && header.isVisible()) internalBridge.emit('window:moveStep', { direction: 'down' }); };
                    break;
                case 'moveLeft':
                    callback = () => { if (header && header.isVisible()) internalBridge.emit('window:moveStep', { direction: 'left' }); };
                    break;
                case 'moveRight':
                    callback = () => { if (header && header.isVisible()) internalBridge.emit('window:moveStep', { direction: 'right' }); };
                    break;
                case 'toggleListen':
                    callback = async () => {
                        try {
                            await this._toggleListenSession();
                        } catch (error) {
                            console.error('[Shortcuts] toggleListen failed:', error.message);
                        }
                    };
                    break;
                case 'toggleSettings':
                    callback = () => this._toggleSettingsWindow();
                    break;
                case 'closeExtraWindows':
                    callback = () => this._closeExtraWindowsToMainMenu();
                    break;
                case 'manualScreenshot':
                    if (this.activeAudioSource && listenService.active?.realtime?.vision) {
                        const ok = this._registerShortcutSafe(accelerator, () => listenService.screen(), action);
                        if (!ok) sendToRenderer('listen:notice', 'Screen shortcut unavailable. Choose a different one in Settings.');
                    }
                    break;
                case 'previousResponse':
                    callback = () => sendToRenderer('navigate-previous-response');
                    break;
                case 'nextResponse':
                    callback = () => sendToRenderer('navigate-next-response');
                    break;
            }
            
            if (callback) {
                this._registerShortcutSafe(accelerator, callback, `"${action}" (${accelerator})`);
            }
        }
        console.log('[Shortcuts] All shortcuts have been registered.');
    }

    _normalizeAccelerator(accelerator) {
        if (!accelerator || typeof accelerator !== 'string') return '';
        let normalized = accelerator.trim().replace(/\s+/g, '');
        if (!normalized) return '';

        normalized = normalized.replace(/CommandOrControl/gi, process.platform === 'darwin' ? 'Cmd' : 'Ctrl');
        normalized = normalized.replace(/Backslash/gi, '\\');

        return normalized;
    }

    _registerShortcutSafe(accelerator, callback, label) {
        try {
            const ok = globalShortcut.register(accelerator, callback);
            if (!ok) {
                console.error(`[Shortcuts] Failed to register shortcut for ${label}: register() returned false`);
            }
            return ok;
        } catch (error) {
            console.error(`[Shortcuts] Failed to register shortcut for ${label}:`, error.message);
            return false;
        }
    }

    unregisterAll() {
        globalShortcut.unregisterAll();
        console.log('[Shortcuts] All shortcuts have been unregistered.');
    }
}


const shortcutsService = new ShortcutsService();

module.exports = shortcutsService;
