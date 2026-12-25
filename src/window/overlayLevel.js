function markScreenOverlay(win) {
    try {
        const user = require('koffi').load('user32.dll');
        const set = user.func('int32_t __stdcall SetPropW(uintptr_t, const void *, uintptr_t)');
        const remove = user.func('uintptr_t __stdcall RemovePropW(uintptr_t, const void *)');
        const buffer = win.getNativeWindowHandle();
        const handle = buffer.length === 8 ? buffer.readBigUInt64LE() : buffer.readUInt32LE();
        const property = Buffer.from('NonRudeHWND\0', 'utf16le');
        const WM_DESTROY = 0x0002;
        if (!set(handle, property, 1)) throw new Error('SetPropW failed');
        win.hookWindowMessage(WM_DESTROY, () => remove(handle, property));
    } catch (error) {
        console.warn('Cannot set the Windows overlay hint', error.message);
    }
}

function keepOnTop(win, timers = globalThis) {
    let timer;

    function cancel() {
        timers.clearTimeout(timer);
        timer = undefined;
    }

    function visible() {
        return !win.isDestroyed() && win.isVisible() && !win.isMinimized();
    }

    function schedule(delay) {
        cancel();
        if (visible()) timer = timers.setTimeout(restore, delay);
    }

    function restore() {
        cancel();
        if (!visible()) return;
        if (!win.isAlwaysOnTop()) win.setAlwaysOnTop(true, 'floating');
        schedule(win.isAlwaysOnTop() ? 1000 : 2000);
    }

    function onShow() {
        restore();
        if (visible() && !win.isAlwaysOnTop()) win.moveTop();
    }

    win.on('show', onShow);
    win.on('restore', onShow);
    win.on('blur', () => schedule(60));
    win.on('focus', () => schedule(60));
    win.on('always-on-top-changed', (_, pinned) => {
        if (!pinned) schedule(60);
    });
    win.on('hide', cancel);
    win.on('minimize', cancel);
    win.once('closed', cancel);
}

module.exports = { keepOnTop, markScreenOverlay };
