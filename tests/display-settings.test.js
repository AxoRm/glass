const assert = require('node:assert/strict');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const { registerDisplaySettings } = require('../src/features/settings/displaySettings');

const defaults = { background: 0, text: 0, controls: 0, icons: 0 };
function display(store = new Map()) {
    const windows = new Map();
    const ipcMain = new EventEmitter();
    ipcMain.handle = ipcMain.on;
    const nativeTheme = {};
    registerDisplaySettings({ ipcMain, nativeTheme }, windows, store);
    function subscribe(name) {
        const sender = new EventEmitter();
        sender.send = (name, value) => sender.emit(name, value);
        sender.isDestroyed = () => false;
        windows.set(name, { webContents: sender });
        const call = (action, ...args) => ipcMain.listeners('display:' + action)[0]({ sender }, ...args);
        return { sender, call };
    }
    return { subscribe, nativeTheme, store };
}

test('Dark defaults and recovery from invalid saved levels', () => {
    const prefs = display();
    const header = prefs.subscribe('header');
    assert.deepEqual(header.call('get'), { theme:'dark', transparency:defaults, maxTransparency:80 });
    assert.equal(prefs.nativeTheme.themeSource, 'dark');
    const invalid = display(new Map([['theme', 'bad'], ['transparency', { text:11, background:91, controls:null, icons:'2' }]]));
    assert.deepEqual(invalid.subscribe('ask').call('get').transparency, { ...defaults, text:11 });
    assert.equal(invalid.nativeTheme.themeSource, 'dark');
});

test('Preview is live, changes are persisted only from Settings and closed views unsubscribe', () => {
    const prefs = display();
    const settings = prefs.subscribe('settings');
    const ask = prefs.subscribe('ask');
    const views = [];
    ask.sender.on('display:changed', data => views.push(data));
    ask.call('get');
    ask.call('get');
    assert.equal(ask.sender.listenerCount('destroyed'), 1);
    const levels = { ...defaults, background:25, text:10, icons:70 };
    assert.equal(ask.call('set', 'theme', 'light'), false);
    ask.call('preview', levels);
    assert.equal(views.length, 0);
    settings.call('preview', levels);
    assert.equal(views.length, 1);
    assert.deepEqual(views[0].transparency, levels);
    assert.deepEqual(ask.call('get').transparency, defaults);
    assert.equal(prefs.store.size, 0);
    assert.ok(settings.call('set', 'theme', 'light'));
    assert.ok(settings.call('set', 'transparency', levels));
    assert.equal(prefs.nativeTheme.themeSource, 'light');
    assert.deepEqual(display(prefs.store).subscribe('header').call('get'), { theme:'light', transparency:levels, maxTransparency:80 });
    ask.sender.emit('destroyed');
    settings.call('set', 'transparency', defaults);
    assert.equal(views.length, 3);
    assert.equal(settings.call('get').theme, 'light');
});

test('Out of range and malformed edits are rejected, and failed saves restore the preview', () => {
    const prefs = display();
    const settings = prefs.subscribe('settings');
    settings.call('get');
    const views = [];
    settings.sender.on('display:changed', data => views.push(data));
    for (const bad of [null, {}, { ...defaults, other:0 }, ...[NaN, 1.5, '2', -1, 81].map(icons => ({ ...defaults, icons }))]) {
        assert.equal(settings.call('set', 'transparency', bad), false);
        settings.call('preview', bad);
    }
    assert.equal(settings.call('set', 'theme', 'auto'), false);
    assert.equal(views.length, 0);
    prefs.store.set = () => { throw Error('Read only'); };
    settings.call('preview', { ...defaults, background:80 });
    assert.equal(settings.call('set', 'transparency', { ...defaults, background:80 }), false);
    assert.deepEqual(views.at(-1).transparency, defaults);
});
