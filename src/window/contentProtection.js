const windows = new Set();
let enabled = true;

function register(win) {
    win.setContentProtection(enabled);
    windows.add(win);
    win.once('closed', () => windows.delete(win));
}

function setEnabled(value) {
    enabled = value;
    for (const win of windows) {
        if (!win.isDestroyed()) win.setContentProtection(enabled);
    }
    return enabled;
}

module.exports = { register, setEnabled, isEnabled: () => enabled };
