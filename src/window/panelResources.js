class PanelResources {
    constructor({ mode, isIdle, delay = 3000, retryDelay = 15000 }) {
        this.mode = mode;
        this.isIdle = isIdle;
        this.delay = delay;
        this.retryDelay = retryDelay;
        this.windows = new Map();
        this.timers = new Map();
        this.checks = new Map();
        this.sequence = 0;
        this.resumeStates = new Map();
    }

    eligible(name, win) {
        return this.mode() === 'memory' && this.windows.get(name) === win && !win.isDestroyed() &&
            !win.isVisible() && !win.requestedVisible && this.isIdle(name, win);
    }

    cancel(name) {
        clearTimeout(this.timers.get(name));
        this.timers.delete(name);
        this.checks.delete(name);
    }

    watch(name, win) {
        this.windows.set(name, win);
        win.on('show', () => this.cancel(name));
        win.on('hide', () => this.schedule(name));
        win.webContents.on('ipc-message', (event, channel, id, state) => {
            if (channel !== 'panel:idle-state' || !this.checks.has(name) || this.checks.get(name) !== id ||
                !this.eligible(name, win)) return;
            this.checks.delete(name);
            if (state?.canRelease === true) {
                if (name === 'settings' && state.resume) this.resumeStates.set(name, state.resume);
                win.destroy();
            } else if (state?.retry) this.schedule(name, this.retryDelay);
        });
        win.on('closed', () => {
            if (this.windows.get(name) !== win) return;
            this.cancel(name);
            this.windows.delete(name);
        });
    }

    restore(name, win) {
        const resume = this.resumeStates.get(name);
        if (resume) {
            win.webContents.send('panel:restore', resume);
            this.resumeStates.delete(name);
        }
    }

    schedule(name, delay = this.delay) {
        this.cancel(name);
        const win = this.windows.get(name);
        if (!win || !this.eligible(name, win)) return;
        const timer = setTimeout(() => {
            this.timers.delete(name);
            if (!this.eligible(name, win)) return;
            const id = ++this.sequence;
            this.checks.set(name, id);
            win.webContents.send('panel:check-idle', id);
        }, delay);
        timer.unref();
        this.timers.set(name, timer);
    }

    updateMode() {
        for (const name of this.windows.keys()) this.schedule(name);
    }

    clear() {
        for (const name of this.timers.keys()) this.cancel(name);
        this.checks.clear();
        this.resumeStates.clear();
    }
}

module.exports = PanelResources;
