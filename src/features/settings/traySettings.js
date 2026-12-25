const { dialog, nativeImage } = require('electron');
const Store = require('electron-store');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const internalBridge = require('../../bridge/internalBridge');

const store = new Store({ name: 'glass-tray', defaults: { name: 'Glass', iconDataUrl: '', systemIconId: '', showTrayIcon: true } });
const defaultIcon = () => nativeImage.createFromPath(path.join(__dirname, '../../ui/assets/logo.png'));
let choosing = false;
const extensions = process.platform === 'win32' ? ['png', 'jpg', 'jpeg', 'ico'] : ['png', 'jpg', 'jpeg'];
const systemChoices = [
    ['2', 'Application'], ['0', 'Document'], ['3', 'Folder'],
    ['22', 'Search'], ['71', 'Audio'], ['72', 'Pictures'],
    ['94', 'Computer'], ['17', 'Network'], ['79', 'Information'],
];
let systemIconsRequest;

function getSettings(includeWindows = true) {
    const saved = store.store;
    const name = typeof saved.name === 'string' && saved.name.trim() ? saved.name : 'Glass';
    let icon = saved.iconDataUrl ? nativeImage.createFromDataURL(saved.iconDataUrl) : nativeImage.createEmpty();
    const customIcon = !icon.isEmpty();
    if (!customIcon) icon = defaultIcon();
    const settings = { name, iconDataUrl: icon.toDataURL(), customIcon, systemIconId: customIcon ? saved.systemIconId || '' : '',
        showTrayIcon: saved.showTrayIcon !== false };
    if (includeWindows) settings.windows = require('./windowsIdentity').getStatus(settings);
    return settings;
}

function fitIcon(image) {
    const { width, height } = image.getSize();
    const scale = 64 / Math.max(width, height);
    const fitted = image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'best' });
    const size = fitted.getSize();
    const bitmap = fitted.toBitmap();
    const square = Buffer.alloc(64 * 64 * 4);
    const left = Math.floor((64 - size.width) / 2);
    const top = Math.floor((64 - size.height) / 2);
    for (let row = 0; row < size.height; row++) {
        bitmap.copy(square, ((top + row) * 64 + left) * 4, row * size.width * 4, (row + 1) * size.width * 4);
    }
    return nativeImage.createFromBitmap(square, { width: 64, height: 64 }).toDataURL();
}

async function getSystemIcons() {
    if (process.platform !== 'win32') return { success: true, icons: [] };
    try {
        if (!systemIconsRequest) {
            systemIconsRequest = (async () => {
                const script = await fs.readFile(path.join(__dirname, 'windowsTrayIcons.ps1'), 'utf8');
                const executable = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
                const { stdout } = await promisify(execFile)(executable,
                    ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
                    { windowsHide: true, timeout: 15000, maxBuffer: 1024 * 1024 });
                const icons = JSON.parse(stdout.replace(/^\uFEFF/, '').trim());
                return systemChoices.map(([id, label]) => {
                    const item = icons.find(icon => icon.id === id);
                    const image = nativeImage.createFromDataURL(item?.iconDataUrl || '');
                    if (image.isEmpty()) throw new Error('Missing Windows icon');
                    return { id, label, iconDataUrl: fitIcon(image) };
                });
            })().catch(error => { systemIconsRequest = undefined; throw error; });
        }
        return { success: true, icons: await systemIconsRequest };
    } catch {
        return { success: false, error: 'Could not load Windows icons. Try again or choose an image.' };
    }
}

async function setSystemIcon(id) {
    if (process.platform !== 'win32' || !systemChoices.some(choice => choice[0] === id)) {
        return { success: false, error: 'Choose one of the Windows icons.' };
    }
    const result = await getSystemIcons();
    if (!result.success) return result;
    return save({ iconDataUrl: result.icons.find(icon => icon.id === id).iconDataUrl, systemIconId: id });
}

function save(settings) {
    try {
        store.set(settings);
        internalBridge.emit('tray:appearance-changed');
        return { success: true };
    } catch {
        return { success: false, error: 'Could not save appearance. Try again.' };
    }
}

function isVisible() {
    return store.get('showTrayIcon') !== false;
}

function setVisible(showTrayIcon) {
    if (typeof showTrayIcon !== 'boolean') return { success: false, error: 'Invalid tray icon setting.' };
    return save({ showTrayIcon });
}

function setName(value) {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name || name.length > 64 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)) {
        return { success: false, error: 'Enter a name of 1–64 characters on one line.' };
    }
    return save({ name });
}

async function chooseIcon(parent) {
    if (choosing) return { canceled: true };
    choosing = true;
    try {
        const options = {
            title: 'Choose app icon',
            properties: ['openFile'],
            filters: [{ name: 'Images', extensions }],
        };
        const { canceled, filePaths } = parent && !parent.isDestroyed()
            ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
        if (canceled || !filePaths.length) return { canceled: true };
        const file = filePaths[0];
        const info = await fs.stat(file);
        if (!info.isFile() || info.size > 5 * 1024 * 1024 || !extensions.includes(path.extname(file).slice(1).toLowerCase())) {
            return { success: false, error: process.platform === 'win32' ? 'Choose a PNG, JPG or ICO image up to 5 MB.' : 'Choose a PNG or JPG image up to 5 MB.' };
        }
        const image = nativeImage.createFromPath(file);
        if (image.isEmpty()) return { success: false, error: 'Could not read this image. Choose another file.' };
        return save({ iconDataUrl: fitIcon(image), systemIconId: '' });
    } catch {
        return { success: false, error: 'Could not open this image. Choose another file.' };
    } finally {
        choosing = false;
    }
}

function reset() {
    return save({ name: 'Glass', iconDataUrl: '', systemIconId: '' });
}

module.exports = { getSettings, isVisible, setVisible, setName, chooseIcon, getSystemIcons, setSystemIcon, reset };
