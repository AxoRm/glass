const maxTransparency = 80;
const layers = ['background', 'text', 'controls', 'icons'];
const validLevel = value => Number.isInteger(value) && value >= 0 && value <= maxTransparency;
const validTransparency = value => value && Object.keys(value).length === layers.length && layers.every(key => validLevel(value[key]));

function registerDisplaySettings({ ipcMain, nativeTheme }, windows, store) {
    const saved = store.get('transparency');
    let transparency = Object.fromEntries(layers.map(key => [key, validLevel(saved?.[key]) ? saved[key] : 0]));
    nativeTheme.themeSource = store.get('theme') === 'light' ? 'light' : 'dark';
    const subscribers = new Set();

    function current() {
        return { theme: nativeTheme.themeSource, transparency, maxTransparency };
    }

    function apply(preview = transparency) {
        const display = { ...current(), transparency: preview };
        for (const sender of subscribers) if (!sender.isDestroyed()) sender.send('display:changed', display);
    }

    const fromSettings = event => windows.get('settings')?.webContents === event.sender;
    ipcMain.handle('display:get', ({ sender }) => {
        if (!subscribers.has(sender)) {
            subscribers.add(sender);
            sender.once('destroyed', () => subscribers.delete(sender));
        }
        return current();
    });
    ipcMain.on('display:preview', (event, value) => {
        if (fromSettings(event) && validTransparency(value)) apply(value);
    });
    ipcMain.handle('display:set', (event, key, value) => {
        if (!fromSettings(event)) return false;
        if (key === 'theme') {
            if (!['light', 'dark'].includes(value)) return false;
        } else if (key !== 'transparency' || !validTransparency(value)) return false;
        try {
            store.set(key, value);
        } catch {
            apply();
            return false;
        }
        if (key === 'theme') nativeTheme.themeSource = value;
        else transparency = value;
        apply();
        return true;
    });
}

module.exports = { registerDisplaySettings };
