const { app } = require('electron');
const Store = require('electron-store');
const internalBridge = require('../../bridge/internalBridge');

const store = new Store({ name: 'glass-processes' });
const panelNames = ['listen', 'ask', 'settings', 'shortcut-settings'];
const modes = ['balanced', 'memory', 'fast'];

function readMode() {
    const saved = store.get('mode');
    if (modes.includes(saved)) return saved;
    return store.get('preloadPanels') === 4 ? 'fast' : 'balanced';
}

let currentMode = readMode();

function mode() {
    return currentMode;
}

function getSettings() {
    return { mode: currentMode, count: app.isReady() ? app.getAppMetrics().length : 0 };
}

function setMode(value) {
    if (!modes.includes(value)) return { success: false, error: 'Choose a performance mode from the list.' };
    try {
        store.set('mode', value);
        currentMode = value;
        internalBridge.emit('windows:resource-mode-changed');
        return { success: true };
    } catch {
        return { success: false, error: 'Could not save the performance mode. Try again.' };
    }
}

module.exports = { getSettings, setMode, mode, panelNames };
