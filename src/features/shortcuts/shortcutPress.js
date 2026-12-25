let keyState;

function windowsKeyDown(code) {
    if (process.platform !== 'win32') return false;
    try {
        keyState ??= require('koffi').load('user32.dll').func('int16_t __stdcall GetAsyncKeyState(int32_t)');
        return Boolean(keyState(code) & 0x8000);
    } catch {
        return false;
    }
}

class ShortcutPress {
    constructor(isDown = windowsKeyDown, timers = globalThis) {
        this.isDown = isDown;
        this.timers = timers;
        this.last = -Infinity;
    }

    accept(accelerator = '', now = performance.now()) {
        if (this.timer) return false;
        const key = accelerator.split('+').at(-1).toUpperCase();
        const code = /^[A-Z0-9]$/.test(key) ? key.charCodeAt(0) : key === '\\' ? 0xdc : 0;
        if (code && this.isDown(code)) {
            this.timer = this.timers.setInterval(() => {
                if (!this.isDown(code)) {
                    this.timers.clearInterval(this.timer);
                    this.timer = null;
                }
            }, 32);
            this.timer.unref?.();
            this.last = -Infinity;
            return true;
        }
        const elapsed = now - this.last;
        this.last = now;
        return elapsed >= 600;
    }
}

module.exports = ShortcutPress;
