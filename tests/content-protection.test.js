const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const protection = require('../src/window/contentProtection');

test('The capture setting applies to current and future windows and releases closed windows', () => {
    const create = () => {
        const win = windowFixture();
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

function windowFixture() {
    const win = new EventEmitter();
    win.history = [];
    win.isDestroyed = () => false;
    win.isVisible = () => true;
    win.getBounds = () => ({ x: 2, y: 1, width: 10, height: 5 });
    win.setContentProtection = value => win.history.push(value);
    return win;
}

test('Concurrent captures keep Glass excluded and restore the user setting after an error', async t => {
    const win = windowFixture();
    const other = windowFixture();
    t.after(() => {
        win.emit('closed');
        other.emit('closed');
        protection.setEnabled(true);
    });
    protection.setEnabled(false);
    protection.register(win);
    let resolve;
    const first = protection.capture(() => new Promise(done => { resolve = done; }), true);
    assert.equal(protection.isEnabled(), false);
    assert.deepEqual(win.history, [false, true]);
    protection.register(other);
    assert.deepEqual(other.history, [true]);
    await assert.rejects(protection.capture(async () => { throw Error('unavailable'); }, true), /unavailable/);
    assert.deepEqual(win.history, [false, true]);
    resolve('first');
    assert.equal((await first).image, 'first');
    assert.deepEqual(win.history, [false, true, false]);
    assert.deepEqual(other.history, [true, false]);
    await assert.rejects(protection.capture(() => { throw Error('failed'); }, true), /failed/);
    assert.equal(win.history.at(-1), false);
    await protection.capture(() => protection.setEnabled(true), true);
    assert.equal(win.history.at(-1), true);
    assert.equal(protection.isEnabled(), true);
    await protection.capture(() => protection.setEnabled(false), true);
    assert.equal(win.history.at(-1), false);
});

test('Fallback covers only visible Glass regions, including positions before and after a move', async t => {
    const win = windowFixture();
    const off = windowFixture();
    off.isVisible = () => false;
    t.after(() => { win.emit('closed'); off.emit('closed'); });
    let x = -88;
    protection.register(win, () => [{ x, y: 42, width: 2, height: 2 }]);
    protection.register(off);
    const { regions } = await protection.capture(() => { x = -80; }, false);
    assert.deepEqual(regions.map(r => r.x), [-88, -80]);
    const { maskRegions } = require('../src/features/common/services/screenMask');
    const size = { width: 80, height: 40 };
    const pixels = Buffer.alloc(size.width * size.height * 4, 25);
    maskRegions(pixels, size, { x: -100, y: 40, width: 40, height: 20 }, [
        ...regions, { x: -120, y: 41, width: 6, height: 2 }, { x: -62, y: 58, width: 100, height: 100 },
    ]);
    const color = (x, y) => [...pixels.subarray((y * 80 + x) * 4, (y * 80 + x + 1) * 4)];
    assert.deepEqual(color(25, 5), [128, 128, 128, 255]);
    assert.deepEqual(color(41, 5), [128, 128, 128, 255]);
    assert.deepEqual(color(79, 39), [128, 128, 128, 255]);
    assert.deepEqual(color(30, 5), [25, 25, 25, 25]);
    assert.deepEqual(color(0, 0), [25, 25, 25, 25]);
});
