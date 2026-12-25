const assert = require('node:assert/strict');
const test = require('node:test');
const ShortcutPress = require('../src/features/shortcuts/shortcutPress');

test('A held visibility key cannot toggle twice, even if the first repeat is delayed', () => {
    let down = true;
    let poll;
    const press = new ShortcutPress(code => down && code === 72, {
        setInterval(fn) { poll = fn; return 1; },
        clearInterval() { poll = null; },
    });
    assert.equal(press.accept('Ctrl+Alt+H', 0), true);
    poll();
    assert.equal(press.accept('Ctrl+Alt+H', 505), false);
    assert.equal(press.accept('Ctrl+Alt+H', 1500), false);
    down = false;
    poll();
    assert.equal(poll, null);
    down = true;
    assert.equal(press.accept('Ctrl+Alt+H', 1580), true);
    down = false;
    poll();
});

test('Repeated shortcut notifications fall back to a quiet interval and independent controls', () => {
    const hide = new ShortcutPress(() => false);
    const highlight = new ShortcutPress(() => false);
    assert.equal(hide.accept('Ctrl+Alt+H', 0), true);
    assert.equal(highlight.accept('Ctrl+Alt+G', 50), true);
    assert.equal(hide.accept('Ctrl+Alt+H', 510), false);
    assert.equal(hide.accept('Ctrl+Alt+H', 550), false);
    assert.equal(hide.accept('Ctrl+Alt+H', 700), false);
    assert.equal(hide.accept('Ctrl+Alt+H', 1310), true);
});
