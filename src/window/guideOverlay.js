const { BrowserWindow, screen } = require('electron');
const path = require('node:path');
const contentProtection = require('./contentProtection');
const { keepOnTop, markScreenOverlay } = require('./overlayLevel');

class GuideOverlay {
    constructor() {
        this.revision = 0;
        this.regions = [];
    }

    async draw(displayId, step) {
        const revision = ++this.revision;
        const display = screen.getAllDisplays().find(item => String(item.id) === displayId);
        if (!display) throw new Error('Display disconnected. Choose another display.');
        if (!this.win || this.win.isDestroyed()) {
            const win = this.win = new BrowserWindow({
                ...display.bounds, show: false, frame: false, transparent: true, focusable: false,
                skipTaskbar: true, hasShadow: false, resizable: false, movable: false,
                enableLargerThanScreen: true, backgroundColor: '#00000000',
                title: 'Glass Live guide',
                webPreferences: {
                    nodeIntegration: false, contextIsolation: true, sandbox: true,
                    preload: path.join(__dirname, '../ui/guide/preload.js'),
                },
            });
            contentProtection.register(win, () => this.regions);
            if (process.platform === 'win32') {
                markScreenOverlay(win);
                keepOnTop(win);
            }
            win.setIgnoreMouseEvents(true);
            win.setAlwaysOnTop(true, 'floating');
            win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
            win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
            win.webContents.on('will-navigate', event => event.preventDefault());
            this.loading = win.loadFile(path.join(__dirname, '../ui/guide/overlay.html'));
        }
        await this.loading;
        if (revision !== this.revision || !this.win || this.win.isDestroyed()) return;
        this.win.setBounds(display.bounds);
        const { x, y, width, height } = display.bounds;
        const [left, top, right, bottom] = step.box;
        const l = x + left * width / 1000;
        const t = y + top * height / 1000;
        const r = x + right * width / 1000;
        const b = y + bottom * height / 1000;
        this.regions = step.text ? [
            { x: l - 3, y: t - 3, width: Math.min(x + width - l, step.text.length * 14 + 6), height: Math.max(24, b - t + 6) },
        ] : [
            { x: l - 10, y: t - 10, width: r - l + 20, height: 20 },
            { x: l - 10, y: b - 10, width: r - l + 20, height: 20 },
            { x: l - 10, y: t, width: 20, height: b - t },
            { x: r - 10, y: t, width: 20, height: b - t },
            { x: Math.min(l - 8, x + width - 160), y: t - y > 42 ? t - 44 : b, width: 160, height: 46 },
        ];
        this.win.webContents.send('guide:draw', step);
        this.win.showInactive();
    }

    clear() {
        this.revision++;
        this.regions = [];
        if (this.win && !this.win.isDestroyed()) this.win.hide();
    }

    close() {
        this.clear();
        if (this.win && !this.win.isDestroyed()) this.win.destroy();
        this.win = null;
    }
}

module.exports = GuideOverlay;
