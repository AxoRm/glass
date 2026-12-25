const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { PointerProbe, createEdgeCursor } = require('../src/window/pointerMatch');

const win = {
    isVisible: () => true,
    isDestroyed: () => false,
    getNativeWindowHandle: () => Buffer.from('3412000000000000', 'hex'),
};

function fixture(t) {
    const children = [];
    const probe = new PointerProbe('GlassPointer.exe', (executable, args, options) => {
        const child = Object.assign(new EventEmitter(), {
            stdin: new PassThrough(), stdout: new PassThrough(), exitCode: null,
            kill() { this.killed = true; },
            executable, args, options,
        });
        children.push(child);
        return child;
    });
    t.after(() => probe.stop());
    return { probe, children };
}

test('invalid coordinates and closed windows never start the native helper', t => {
    const { probe, children } = fixture(t);
    for (const [x, y] of [[-1, 0], [1, 100000], [0.1, 0], [0, NaN], [null, 8]]) {
        assert.equal(probe.lookup(win, x, y), 'default');
    }
    assert.equal(probe.lookup({ ...win, isVisible: () => false }, 0, 0), 'default');
    assert.equal(probe.lookup({ ...win, isDestroyed: () => true }, 0, 0), 'default');
    assert.equal(children.length, 0);
});

test('one request at a time sends only the window and point, and accepts only known cursor shapes', async t => {
    const { probe, children } = fixture(t);
    const first = probe.lookup(win, 0, 99999);
    const [child] = children;
    assert.equal(child.executable, 'GlassPointer.exe');
    assert.deepEqual(child.args, [String(process.pid)]);
    assert.equal(child.options.windowsHide, true);
    assert.equal(probe.lookup(win, 56, 90), 'default');
    assert.equal(child.stdin.read().toString(), '4660 0 99999\n');
    child.stdout.write('text\r\n');
    assert.equal(await first, 'text');
    for (const [value, expected] of [
        ['pointer', 'pointer'], ['url(fake), pointer', 'default'], ['move', 'move'], ['grabbing', 'grabbing'],
        ['vertical-text', 'vertical-text'], ['zoom-in', 'zoom-in'], ['none', 'default'], ['bogus', 'default'],
    ]) {
        const response = probe.lookup(win, 2, 5);
        child.stdout.write(value + '\n');
        assert.equal(await response, expected);
    }
    assert.equal(children.length, 1);
});

test('disabling cursor matching cancels an outstanding request and ignores its late answer', async t => {
    const { probe, children } = fixture(t);
    const pending = probe.lookup(win, 8, 3);
    probe.stop();
    assert.equal(await pending, 'default');
    assert.equal(children[0].killed, true);
    const next = probe.lookup(win, 9, 3);
    children[0].stdout.write('pointer\n');
    children[1].stdout.write('text\n');
    assert.equal(await next, 'text');
});

test('an unresponsive provider cannot block subsequent mouse events or cause a launch loop', async t => {
    const { probe, children } = fixture(t);
    const initial = probe.lookup(win, 2, 1);
    children[0].stdout.write('text\n');
    assert.equal(await initial, 'text');
    assert.equal(await probe.lookup(win, 3, 5), 'default');
    assert.equal(children[0].killed, true);
    assert.equal(probe.lookup(win, 2, 3), 'default');
    assert.equal(children.length, 1);
});

test('a failed native helper gives control back to the default cursor', async t => {
    const { probe, children } = fixture(t);
    const pending = probe.lookup(win, 12, 14);
    children[0].emit('error', new Error('helper unavailable'));
    assert.equal(await pending, 'default');
    assert.equal(probe.lookup(win, 3, 3), 'default');
    assert.equal(children.length, 1);
});

function edgeFixture() {
    const current = { x: 0, y: 0, width: 1000, height: 100, root: 4660, applied: [] };
    const api = {
        GetCursorPos(point) {
            point.writeInt32LE(current.x - 2400);
            point.writeInt32LE(current.y + 120, 4);
            return 1;
        },
        ScreenToClient(handle, point) {
            assert.equal(handle, 4660n);
            point.writeInt32LE(point.readInt32LE() + 2400);
            point.writeInt32LE(point.readInt32LE(4) - 120, 4);
            return 1;
        },
        GetClientRect(handle, rect) {
            rect.writeInt32LE(current.width, 8);
            rect.writeInt32LE(current.height, 12);
            return 1;
        },
        WindowFromPoint(packed) {
            assert.equal(Number(BigInt.asIntN(32, packed)), current.x - 2400);
            assert.equal(Number(packed >> 32n), current.y + 120);
            return 17;
        },
        GetAncestor: () => current.root,
        LoadCursorW: (_, shape) => shape,
        SetCursor: handle => current.applied.push(handle),
    };
    current.refresh = createEdgeCursor({
        load: () => ({ func: declaration => api[declaration.split('(')[0].split(' ').at(-1)] }),
    });
    return current;
}

test('updates the outermost pixels using the current Windows cursor scheme on a secondary display', () => {
    const state = edgeFixture();
    for (const [x, y, shape] of [[420, 0, 'ew-resize'], [420, 99, 'text'], [0, 40, 'pointer'], [999, 40, 'ns-resize']]) {
        Object.assign(state, { x, y });
        state.refresh(win, x, y, shape);
    }
    assert.deepEqual(state.applied, [32644, 32513, 32649, 32645]);
});

function loadPointerEvents(events, ipcRenderer, overrides = {}) {
    const source = require('node:fs').readFileSync(require.resolve('../src/preload'), 'utf8');
    require('node:vm').runInNewContext(source, {
        process: { platform: 'win32' },
        require: () => ({ ipcRenderer, contextBridge: { exposeInMainWorld() {} } }),
        document: { documentElement: { style: { setProperty() {}, removeProperty() {} } } },
        window: {
            addEventListener: events.on.bind(events),
            devicePixelRatio: 1.5749999284744263,
            visualViewport: { width: 461.5873107910156, height: 48.253971099853516 },
        },
        performance, requestAnimationFrame: setImmediate, cancelAnimationFrame: clearImmediate,
        setTimeout() {}, clearTimeout, ...overrides,
    });
}

test('a fast drag keeps its original press and final release even when there are no intermediate moves', async () => {
    const events = new EventEmitter();
    const ipcRenderer = new EventEmitter();
    const sent = [];
    ipcRenderer.invoke = async name => name === 'settings:get-pointer-match' ? { enabled: true } : 'default';
    ipcRenderer.send = (...args) => sent.push(args);
    class Element {
        setPointerCapture(id) { this.capture = id; }
        hasPointerCapture(id) { return this.capture === id; }
        releasePointerCapture() { this.capture = null; }
    }
    const grip = new Element();
    loadPointerEvents(events, ipcRenderer, { Element, getComputedStyle: () => ({ getPropertyValue: () => '1' }) });
    await new Promise(resolve => setImmediate(resolve));
    const emit = (type, x, y, extra = {}) => events.emit(type, {
        type, screenX: x, screenY: y, clientX: 21, clientY: 23, pointerId: 7, pointerType: 'mouse',
        isTrusted: true, button: 0, buttons: 1, composedPath: () => [grip], preventDefault() {}, ...extra,
    });
    emit('pointerdown', 5, 6, { isTrusted: false });
    emit('pointerdown', -32, 90);
    emit('pointerup', 300, 75, { pointerId: 8 });
    emit('pointerup', 120, 4);
    emit('pointerdown', 120, 4);
    emit('pointermove', 100, -12);
    emit('pointercancel', 0, 0);
    emit('pointerup', 300, 800);
    assert.deepEqual(sent, [
        ['pointer:drag', 'start', -32, 90], ['pointer:drag', 'end', 120, 4],
        ['pointer:drag', 'start', 120, 4], ['pointer:drag', 'move', 100, -12], ['pointer:drag', 'end'],
    ]);
    assert.equal(grip.capture, null);
});

test('a rounded viewport cannot shift the pointer on a scaled toolbar', async () => {
    const state = edgeFixture();
    Object.assign(state, { width: 725, height: 75 });
    const events = new EventEmitter();
    const ipcRenderer = new EventEmitter();
    const queries = [];
    ipcRenderer.invoke = async (name, x, y) => {
        if (name === 'settings:get-pointer-match') return { enabled: true };
        assert.equal(name, 'pointer:lookup');
        queries.push([x, y]);
        const shape = x === 525 ? 'ew-resize' : x === 556 ? 'default' : 'text';
        state.refresh(win, x, y, shape);
        return shape;
    };
    loadPointerEvents(events, ipcRenderer);
    const flush = () => new Promise(resolve => setImmediate(resolve));
    await flush();
    for (const [px, clientX] of [[525, 333.3333435058594], [556, 353.0158996582031], [198, 125.71428680419922]]) {
        state.x = px;
        events.emit('pointermove', { isTrusted: true, pointerType: 'mouse', clientX, clientY: 0 });
        await flush();
    }
    assert.deepEqual(queries, [[525, 0], [556, 0], [198, 0]]);
    state.refresh(win, 196, 0, 'pointer');
    assert.deepEqual(state.applied, [32644, 32512, 32513]);
});

test('native edge refresh ignores stale positions, other windows, the panel interior and invalid shapes', () => {
    const state = edgeFixture();
    state.refresh(win, NaN, 0, 'text');
    state.refresh(win, 0, 0, 'other');
    state.refresh(win, 0, 0, 'zoom-in');
    state.refresh(win, 400, 0, 'text');
    state.refresh({ ...win, isVisible: () => false }, 0, 0, 'text');
    state.refresh({ ...win, isDestroyed: () => true }, 0, 0, 'text');
    state.root = 28;
    state.refresh(win, 0, 0, 'text');
    state.root = 4660;
    for (const [x, y] of [[440, 45], [-1, 0], [1000, 50], [10, 100], [10, -1]]) {
        Object.assign(state, { x, y });
        state.refresh(win, Math.max(0, x), Math.max(0, y), 'text');
    }
    assert.deepEqual(state.applied, []);
});
