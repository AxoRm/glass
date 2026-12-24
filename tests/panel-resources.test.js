const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const { setTimeout: wait } = require('node:timers/promises');
const PanelResources = require('../src/window/panelResources');

function fixture(t, state = { canRelease: true }, panel = 'ask') {
    const config = { mode: 'memory', idle: true };
    const resources = new PanelResources({ mode: () => config.mode, isIdle: () => config.idle, delay: 5, retryDelay: 10 });
    const win = new EventEmitter();
    win.visible = false;
    win.destroyed = false;
    win.isVisible = () => win.visible;
    win.isDestroyed = () => win.destroyed;
    win.webContents = new EventEmitter();
    win.webContents.send = async (channel, id) => {
        assert.equal(channel, 'panel:check-idle');
        win.emit('query', id);
        const reply = typeof state === 'function' ? await state() : state;
        win.webContents.emit('ipc-message', {}, 'panel:idle-state', id, reply);
    };
    win.destroy = () => { win.destroyed = true; win.emit('closed'); };
    resources.watch(panel, win);
    t.after(() => resources.clear());
    return { config, resources, win };
}

async function untilEvent(win, event) {
    const timer = setTimeout(() => win.emit('error', new Error('Timed out waiting for ' + event)), 1000);
    try { await once(win, event); } finally { clearTimeout(timer); }
}

test('memory mode releases an empty closed panel and keeps its navigation state for reopening', async t => {
    const resume = { tab: 'Controls', scroll: 420 };
    const { resources, win } = fixture(t, { canRelease: true, resume }, 'settings');
    resources.schedule('settings');
    await untilEvent(win, 'closed');
    assert.equal(win.isDestroyed(), true);
    const calls = [];
    const next = { webContents: { send: (...args) => calls.push(args) } };
    resources.restore('settings', next);
    resources.restore('settings', next);
    assert.deepEqual(calls, [['panel:restore', resume]]);
});

test('balanced and fast modes keep closed panels in memory', async t => {
    const { config, resources, win } = fixture(t);
    for (const mode of ['balanced', 'fast']) {
        config.mode = mode;
        resources.updateMode();
        await wait(20);
        assert.equal(win.isDestroyed(), false);
        assert.equal(resources.timers.size, 0);
    }
});

test('a panel with a draft stays loaded and can be released after the draft is cleared', async t => {
    let draft = 'An unfinished question';
    const { resources, win } = fixture(t, () => ({ canRelease: !draft }));
    resources.schedule('ask');
    await wait(30);
    assert.equal(win.isDestroyed(), false);
    draft = '';
    win.emit('show');
    win.emit('hide');
    await untilEvent(win, 'closed');
    assert.equal(win.isDestroyed(), true);
});

test('opening a panel while its release check is pending cancels destruction', async t => {
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    const { resources, win } = fixture(t, () => pending);
    const queried = untilEvent(win, 'query');
    resources.schedule('ask');
    await queried;
    win.requestedVisible = true;
    win.visible = true;
    win.emit('show');
    finish({ canRelease: true });
    await wait(20);
    assert.equal(win.isDestroyed(), false);
});

test('audio, streaming or a mode change starting during a release check keeps the panel', async t => {
    for (const reason of ['work', 'mode']) {
        let finish;
        const pending = new Promise(resolve => { finish = resolve; });
        const { config, resources, win } = fixture(t, () => pending);
        const queried = untilEvent(win, 'query');
        resources.schedule('ask');
        await queried;
        if (reason === 'work') config.idle = false;
        else { config.mode = 'balanced'; resources.updateMode(); }
        finish({ canRelease: true });
        await wait(20);
        assert.equal(win.isDestroyed(), false);
    }
});

test('a late reply from an old window cannot release its replacement', async t => {
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    const { resources, win } = fixture(t, () => pending);
    const queried = untilEvent(win, 'query');
    resources.schedule('ask');
    await queried;
    const replacement = new EventEmitter();
    replacement.webContents = new EventEmitter();
    replacement.isDestroyed = () => false;
    replacement.isVisible = () => true;
    resources.watch('ask', replacement);
    finish({ canRelease: true });
    await wait(20);
    assert.equal(win.isDestroyed(), false);
    assert.equal(resources.windows.get('ask'), replacement);
});
