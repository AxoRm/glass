const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');

const cursors = new Map(Object.entries({
    default: 32512, text: 32513, pointer: 32649, crosshair: 32515,
    'ew-resize': 32644, 'ns-resize': 32645, 'nwse-resize': 32642, 'nesw-resize': 32643, move: 32646,
    help: 32651, wait: 32514, progress: 32650, 'not-allowed': 32648, 'no-drop': 32648,
}));
const supported = new Set([...cursors.keys(), 'vertical-text', 'context-menu', 'cell', 'copy', 'alias', 'grab', 'grabbing', 'zoom-in', 'zoom-out']);

function validPoint(x, y) {
    return [x, y].every(n => Number.isInteger(n) && n >= 0 && n < 100000);
}

function createEdgeCursor(koffi) {
    const user = koffi.load('user32.dll');
    const position = user.func('int __stdcall GetCursorPos(void *)');
    const windowAt = user.func('uintptr_t __stdcall WindowFromPoint(uint64_t)');
    const ancestor = user.func('uintptr_t __stdcall GetAncestor(uintptr_t, uint32_t)');
    const clientPoint = user.func('int __stdcall ScreenToClient(uintptr_t, void *)');
    const clientRect = user.func('int __stdcall GetClientRect(uintptr_t, void *)');
    const loadCursor = user.func('uintptr_t __stdcall LoadCursorW(uintptr_t, uintptr_t)');
    const setCursor = user.func('uintptr_t __stdcall SetCursor(uintptr_t)');
    const point = Buffer.alloc(8), rect = Buffer.alloc(16);
    return (win, x, y, shape) => {
        if (!validPoint(x, y) || !cursors.has(shape) || win.isDestroyed() || !win.isVisible() || !position(point)) return;
        const handle = win.getNativeWindowHandle().readBigUInt64LE();
        const screenPoint = point.readBigUInt64LE();
        if (!clientPoint(handle, point) || !clientRect(handle, rect)) return;
        const px = point.readInt32LE(), py = point.readInt32LE(4);
        const width = rect.readInt32LE(8), height = rect.readInt32LE(12);
        const edge = Math.min(px, py, width - 1 - px, height - 1 - py);
        if (edge < 0 || edge > 12 || Math.abs(px - x) > 1 || Math.abs(py - y) > 1) return;
        const hit = windowAt(screenPoint);
        if (!hit || BigInt(ancestor(hit, 2)) !== handle) return;
        const cursor = loadCursor(0, cursors.get(shape));
        if (cursor) setCursor(cursor);
    };
}

class PointerProbe {
    constructor(executable, launch = spawn) {
        this.executable = executable;
        this.launch = launch;
        this.retryAfter = 0;
    }

    stop() {
        clearTimeout(this.idle);
        clearTimeout(this.timeout);
        const child = this.child;
        this.child = null;
        if (child && child.exitCode === null && !child.killed) child.kill();
        this.pending?.('default');
        this.pending = null;
    }

    start() {
        const child = this.child = this.launch(this.executable, [String(process.pid)], {
            windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
        });
        const failed = () => {
            if (this.child !== child) return;
            this.retryAfter = Date.now() + 5000;
            this.stop();
        };
        child.on('error', failed);
        child.once('exit', failed);
        child.stdin.on('error', failed);
        const lines = createInterface({ input: child.stdout });
        lines.on('error', failed);
        lines.on('line', value => {
            if (this.child !== child || !this.pending) return;
            clearTimeout(this.timeout);
            this.pending(supported.has(value) ? value : 'default');
            this.pending = null;
            this.idle = setTimeout(() => this.stop(), 30000);
        });
    }

    lookup(win, x, y) {
        if (this.pending || Date.now() < this.retryAfter || !win || win.isDestroyed() || !win.isVisible() ||
            !validPoint(x, y)) return 'default';
        const starting = !this.child;
        try {
            const handle = win.getNativeWindowHandle().readBigUInt64LE();
            if (starting) this.start();
            clearTimeout(this.idle);
            const result = new Promise(resolve => { this.pending = resolve; });
            this.timeout = setTimeout(() => {
                this.retryAfter = Date.now() + 3000;
                this.stop();
            }, starting ? 1200 : 350);
            this.child.stdin.write(handle + ' ' + x + ' ' + y + '\n');
            return result;
        } catch {
            this.stop();
            return 'default';
        }
    }
}

function registerPointerMatch({ app, ipcMain, BrowserWindow }, { windowPool: pool, startPointerDrag }) {
    if (process.platform !== 'win32') return;
    const Store = require('electron-store');
    const store = new Store({ name: 'glass-pointer' });
    const file = path.join(app.isPackaged ? process.resourcesPath : path.join(app.getAppPath(), 'public', 'build'), 'GlassPointer.exe');
    const probe = new PointerProbe(file);
    const available = fs.existsSync(file);
    let enabled = available && store.get('match', false) === true;
    const settings = () => ({ available, enabled });
    let drag;
    ipcMain.on('pointer:drag', ({ sender }, phase, x, y) => {
        if (!enabled) return;
        const win = BrowserWindow.fromWebContents(sender);
        if (!win || win.isDestroyed()) return;
        const point = [x, y].every(n => Number.isFinite(n) && Math.abs(n) < 100000)
            ? { x: Math.round(x), y: Math.round(y) } : null;
        if (phase === 'start') {
            if (!point || !win.isVisible() || !['header', 'settings', 'shortcut-settings'].some(name => pool.get(name) === win)) return;
            drag = { win, move: startPointerDrag(win, point) };
        } else if (drag?.win === win) {
            const move = drag.move;
            const active = point && win.isVisible();
            if (phase !== 'move' || !active) drag = null;
            if (active && (phase === 'move' || phase === 'end')) move(point);
        }
    });
    ipcMain.handle('settings:get-pointer-match', settings);
    ipcMain.handle('settings:set-pointer-match', ({ sender }, value) => {
        const allowedSender = ['settings', 'header'].some(name => pool.get(name)?.webContents === sender);
        if (!allowedSender || !available || typeof value !== 'boolean') return false;
        store.set('match', value);
        enabled = value;
        drag = null;
        if (!enabled) probe.stop();
        for (const win of pool.values()) {
            if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('pointer:match', settings());
        }
        return true;
    });
    let refreshEdge;
    let lookups = Promise.resolve();
    ipcMain.handle('pointer:lookup', ({ sender }, x, y) => {
        if (!enabled) return 'default';
        const win = BrowserWindow.fromWebContents(sender);
        if (!win || ![...pool.values()].includes(win)) return 'default';
        lookups = lookups.then(async () => {
            if (!enabled) return 'default';
            const shape = await probe.lookup(win, x, y);
            if (enabled && !drag && refreshEdge !== null) {
                try {
                    refreshEdge ??= createEdgeCursor(require('koffi'));
                    refreshEdge(win, x, y, shape);
                } catch (error) {
                    refreshEdge = null;
                    console.warn('Using CSS cursor matching only', error.message);
                }
            }
            return shape;
        });
        return lookups;
    });
    app.once('before-quit', () => probe.stop());
}

module.exports = { PointerProbe, createEdgeCursor, registerPointerMatch };
