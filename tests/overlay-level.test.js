const { EventEmitter } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const { keepOnTop } = require('../src/window/overlayLevel');

function fixture() {
    const tasks = new Map();
    const timers = {
        setTimeout(fn, delay) {
            const id = Symbol();
            tasks.set(id, { fn, delay });
            return id;
        },
        clearTimeout(id) { tasks.delete(id); },
    };
    const win = Object.assign(new EventEmitter(), {
        pinned: false, visible: false, minimized: false, closed: false, calls: 0,
        isVisible() { return this.visible; },
        isMinimized() { return this.minimized; },
        isDestroyed() { return this.closed; },
        isAlwaysOnTop() { return this.pinned; },
        setAlwaysOnTop(flag, level) {
            assert.equal(flag, true);
            assert.equal(level, 'floating');
            this.pinned = flag;
            this.calls++;
            this.emit('always-on-top-changed', {}, flag);
        },
    });
    keepOnTop(win, timers);
    const tick = () => {
        assert.equal(tasks.size, 1);
        const [id, task] = tasks.entries().next().value;
        tasks.delete(id);
        task.fn();
    };
    return { win, tick, tasks };
}

test('show and restore pin the visible overlay without requesting focus or reordering pinned windows', () => {
    const { win, tick, tasks } = fixture();
    assert.equal(tasks.size, 0);
    win.visible = true;
    win.emit('show');
    assert.equal(win.calls, 1);
    win.emit('focus');
    win.emit('blur');
    tick();
    assert.equal(win.calls, 1);
    win.pinned = false;
    win.emit('blur');
    tick();
    assert.equal(win.calls, 2);
    win.pinned = false;
    win.emit('always-on-top-changed', {}, false);
    tick();
    assert.equal(win.calls, 3);
    win.pinned = false;
    tick();
    assert.equal(win.calls, 4);
    assert.equal(tasks.size, 1);
});

test('a temporary refusal retries without repeatedly raising the window or stealing focus', () => {
    const { win, tick, tasks } = fixture();
    let moves = 0;
    const pin = win.setAlwaysOnTop;
    win.setAlwaysOnTop = () => { win.calls++; };
    win.moveTop = () => { moves++; };
    win.visible = true;
    win.emit('show');
    assert.equal(moves, 1);
    assert.equal(tasks.values().next().value.delay, 2000);
    tick();
    assert.equal(win.calls, 2);
    assert.equal(moves, 1);
    win.setAlwaysOnTop = pin;
    tick();
    assert.equal(win.pinned, true);
    assert.equal(win.calls, 3);
    tick();
    assert.equal(win.calls, 3);
    assert.equal(moves, 1);
});

test('hidden, minimized and closed overlays cancel pending pin requests', () => {
    const { win, tasks } = fixture();
    win.visible = true;
    win.emit('show');
    const pending = tasks.values().next().value.fn;
    win.visible = false;
    win.pinned = false;
    win.emit('hide');
    win.emit('blur');
    pending();
    assert.equal(tasks.size, 0);
    assert.equal(win.calls, 1);
    win.visible = true;
    win.emit('show');
    win.minimized = true;
    win.emit('minimize');
    assert.equal(tasks.size, 0);
    win.minimized = false;
    win.pinned = false;
    win.emit('restore');
    assert.equal(win.calls, 3);
    win.closed = true;
    win.emit('closed');
    win.emit('always-on-top-changed', {}, false);
    assert.equal(tasks.size, 0);
});
