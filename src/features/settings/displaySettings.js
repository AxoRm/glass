const { paint, defaults, validColors } = require('./displayColors');
const maxTransparency = 100;
const layers = ['background', 'text', 'controls', 'icons'];
const validLevel = value => Number.isInteger(value) && value >= 0 && value <= maxTransparency;
const validTransparency = value => value && Object.keys(value).length === layers.length && layers.every(key => validLevel(value[key]));

function registerDisplaySettings({ ipcMain, nativeTheme }, windows, store) {
    const saved = store.get('transparency');
    let transparency = Object.fromEntries(layers.map(key => [key, validLevel(saved?.[key]) ? saved[key] : 0]));
    nativeTheme.themeSource = store.get('theme') === 'light' ? 'light' : 'dark';
    const palette = store.get('colors');
    let colors = validColors(palette) ? palette : { dark: {}, light: {} };
    const subscribers = new Set();

    function current(levels = transparency, overrides = colors) {
        const theme = nativeTheme.themeSource;
        return { theme, transparency: levels, maxTransparency, colors: overrides, defaults, paint: paint(theme, overrides, levels) };
    }

    function apply(levels, overrides) {
        const display = current(levels, overrides);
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
    ipcMain.on('display:preview', (event, value, key = 'transparency') => {
        if (!fromSettings(event)) return;
        if (key === 'transparency' && validTransparency(value)) apply(value);
        if (key === 'colors' && validColors(value)) apply(undefined, value);
    });
    function save(key, value) {
        if (key === 'theme') {
            if (!['light', 'dark'].includes(value)) return false;
        } else if (key === 'colors') {
            if (!validColors(value)) return false;
        } else if (key !== 'transparency' || !validTransparency(value)) return false;
        try {
            store.set(key, value);
        } catch {
            apply();
            return false;
        }
        if (key === 'theme') nativeTheme.themeSource = value;
        else if (key === 'colors') colors = value;
        else transparency = value;
        apply();
        return true;
    }
    ipcMain.handle('display:set', (event, key, value) => fromSettings(event) && save(key, value));
    return () => {
        if (!save('transparency', Object.fromEntries(layers.map(key => [key, 0])))) return;
        const settings = windows.get('settings');
        if (settings && !settings.isDestroyed()) settings.webContents.send('display:reset');
    };
}

module.exports = { registerDisplaySettings };
