const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const protection = require('../src/window/contentProtection');

test('The capture setting applies to current and future windows and releases closed windows', () => {
    const create = () => {
        const win = new EventEmitter();
        win.history = [];
        win.isDestroyed = () => false;
        win.setContentProtection = value => win.history.push(value);
        protection.register(win);
        return win;
    };
    const panel = create();
    const guide = create();
    assert.equal(protection.isEnabled(), true);
    assert.equal(protection.setEnabled(false), false);
    guide.emit('closed');
    const nextGuide = create();
    assert.equal(protection.setEnabled(true), true);
    assert.deepEqual(panel.history, [true, false, true]);
    assert.deepEqual(guide.history, [true, false]);
    assert.deepEqual(nextGuide.history, [false, true]);
    panel.emit('closed');
    nextGuide.emit('closed');
});
