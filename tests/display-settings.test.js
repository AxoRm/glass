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
    const reset = registerDisplaySettings({ ipcMain, nativeTheme }, windows, store);
    function subscribe(name) {
        const sender = new EventEmitter();
        sender.send = (name, value) => sender.emit(name, value);
        sender.isDestroyed = () => false;
        windows.set(name, { webContents: sender, isDestroyed: () => false });
        const call = (action, ...args) => ipcMain.listeners('display:' + action)[0]({ sender }, ...args);
        return { sender, call };
    }
    return { subscribe, nativeTheme, store, reset };
}

test('Dark defaults and recovery from invalid saved levels', () => {
    const prefs = display();
    const header = prefs.subscribe('header');
    assert.deepEqual(header.call('get').transparency, defaults);
    assert.equal(header.call('get').maxTransparency, 100);
    assert.equal(prefs.nativeTheme.themeSource, 'dark');
    const invalid = display(new Map([['theme', 'bad'], ['transparency', { text:11, background:101, controls:null, icons:'2' }]]));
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
    const restored = display(prefs.store).subscribe('header').call('get');
    assert.equal(restored.theme, 'light');
    assert.deepEqual(restored.transparency, levels);
    assert.equal(restored.maxTransparency, 100);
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
    for (const bad of [null, {}, { ...defaults, other:0 }, ...[NaN, 1.5, '2', -1, 101].map(icons => ({ ...defaults, icons }))]) {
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

test('Color previews are temporary, validated and independent by theme. Tray reset keeps colors', () => {
    const prefs = display();
    const settings = prefs.subscribe('settings');
    const header = prefs.subscribe('header');
    const views = [];
    header.sender.on('display:changed', data => views.push(data));
    header.call('get');
    const colors = { dark:{accent:'#3e42cb',field:'#fff0af'}, light:{accent:'#ff7700'} };
    for (const value of [null, [], {dark:{}}, {light:{},dark:{accent:'url(bad)'}}, {light:[],dark:{}}, {...colors,light:{extra:'#ff5500'}}]) {
        assert.equal(settings.call('set', 'colors', value), false);
        settings.call('preview', value, 'colors');
    }
    header.call('preview', colors, 'colors');
    assert.equal(views.length, 0);
    settings.call('preview', colors, 'colors');
    assert.equal(views[0].paint.field, '#fff0af');
    assert.equal(header.call('get').paint.field, undefined);
    assert.ok(settings.call('set', 'colors', colors));
    assert.ok(settings.call('set', 'theme', 'light'));
    assert.equal(header.call('get').paint.accent, '#ff7700');
    assert.equal(header.call('get').paint.field, undefined);
    assert.ok(settings.call('set', 'transparency', {background:100, controls:100, text:100, icons:100}));
    assert.equal(display(prefs.store).subscribe('ask').call('get').transparency.text, 100);
    let restored = false;
    settings.sender.once('display:reset', () => {restored=true;});
    prefs.reset();
    assert.ok(restored);
    assert.deepEqual(header.call('get').transparency, defaults);
    assert.deepEqual(display(prefs.store).subscribe('ask').call('get').colors, colors);
});

test('Label contrast follows the actual button fill over each theme surface', () => {
    const { defaults: palettes, contrast, blend, paint } = require('../src/features/settings/displayColors');
    for (const [theme, {surface}] of Object.entries(palettes)) {
        for (const color of ['#FFFFFF','#000000','#ffad50','#8500ff','#2277cc','#76f8ab','#767676']) {
            for (const controls of [0,20,50,80,95,100]) {
                const tokens = paint(theme, { [theme]:{accent:color, field:color} }, {controls});
                const fill = blend(color, surface, 1 - controls/100);
                assert.ok(contrast(fill,tokens['on-accent']) >= 4.5);
                assert.ok(contrast(fill,tokens['on-field']) >= 4.5);
                assert.ok(contrast(surface,tokens['accent-label']) >= 4.5);
            }
        }
    }
});
