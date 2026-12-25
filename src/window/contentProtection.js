const windows = new Map();
let enabled = true;
let capturing = 0;
let ready;
let checkAffinity;

function protect(win, value) {
    if (!win.isDestroyed()) win.setContentProtection(value);
}

function register(win, regions = () => [win.getBounds()]) {
    protect(win, enabled || capturing > 0);
    windows.set(win, regions);
    win.once('closed', () => windows.delete(win));
}

function apply(value) {
    for (const win of windows.keys()) protect(win, value);
}

function setEnabled(value) {
    enabled = value;
    if (!capturing) apply(enabled);
    return enabled;
}

function excluded(win) {
    if (process.platform !== 'win32') return false;
    try {
        if (!checkAffinity) {
            const user = require('koffi').load('user32.dll');
            checkAffinity = user.func('int32_t __stdcall GetWindowDisplayAffinity(uintptr_t, _Out_ uint32_t *)');
        }
        const buffer = win.getNativeWindowHandle();
        const handle = buffer.length === 8 ? buffer.readBigUInt64LE() : buffer.readUInt32LE();
        const value = [0];
        return checkAffinity(handle, value) && value[0] === 0x11;
    } catch {
        return false;
    }
}

function regionsToMask() {
    const bounds = [];
    for (const [win, regions] of windows) {
        if (!win.isDestroyed() && win.isVisible() && !excluded(win)) bounds.push(...regions());
    }
    return bounds;
}

async function capture(read, native = process.platform === 'win32') {
    try {
        if (native) {
            if (++capturing === 1 && !enabled) {
                apply(true);
                ready = new Promise(resolve => setTimeout(resolve, 40));
            }
            await ready;
        }
        const regions = regionsToMask();
        const image = await read();
        return { image, regions: [...regions, ...regionsToMask()] };
    } finally {
        if (native && --capturing === 0) {
            ready = null;
            if (!enabled) apply(false);
        }
    }
}

module.exports = { register, setEnabled, isEnabled: () => enabled, capture };
