const test = require('node:test');
const assert = require('node:assert/strict');
const { rememberPanelSize, panelBounds, setPanelBounds, beginPanelDrag } = require('../src/window/panelBounds');
const SmoothMovementManager = require('../src/window/smoothMovementManager');

function fractionalDisplay() {
    let rect;
    const win = {
        isDestroyed: () => false,
        getBounds: () => ({ ...rect }),
        setBounds({ x, y, width, height }) {
            rect = { x: x - 1, y: y - 1, width: width + 2, height: height + 2 };
        },
    };
    const initial = { x: 700, y: 120, width: 460, height: 47 };
    rememberPanelSize(win, initial);
    setPanelBounds(win, initial);
    return { win, initial };
}

test('repeated moves on a fractional display do not inflate the toolbar or shift it to the left', () => {
    const { win, initial } = fractionalDisplay();
    for (let i = 0; i < 100; i++) {
        const bounds = panelBounds(win);
        setPanelBounds(win, { ...bounds, x: bounds.x + (i % 2 ? 80 : -80) });
    }
    assert.deepEqual(panelBounds(win), initial);
    assert.deepEqual(win.getBounds(), { x: 699, y: 119, width: 462, height: 49 });
});

test('pointer drags apply each displacement from the initial grab without drift on fractional displays', () => {
    const { win, initial } = fractionalDisplay();
    const anchor = { x: 716, y: 145 };
    const move = beginPanelDrag(win, anchor);
    for (let i = 0; i < 100; i++) {
        move({ x: anchor.x - i, y: anchor.y + i });
        assert.deepEqual(panelBounds(win), { ...initial, x: initial.x - i, y: initial.y + i });
    }
    move({ x: -18, y: 0 });
    assert.deepEqual(panelBounds(win), { ...initial, x: -34, y: -25 });
    move(anchor);
    assert.deepEqual(panelBounds(win), initial);
});

test('native dragging takes precedence over a previous target and preserves intentional resizes', () => {
    const { win, initial } = fractionalDisplay();
    win.setBounds({ ...initial, x: 250, y: 31 });
    assert.deepEqual(panelBounds(win), { ...initial, x: 249, y: 30 });
    const resized = { ...panelBounds(win), width: 600, height: 360 };
    rememberPanelSize(win, resized);
    setPanelBounds(win, resized);
    assert.deepEqual(panelBounds(win), resized);
});

test('keyboard movement uses the intended size and a native drag can stop a pending animation', async () => {
    const { win, initial } = fractionalDisplay();
    const movement = new SmoothMovementManager(new Map([['header', win]]));
    const move = x => new Promise(resolve => {
        movement.animateWindowPosition(win, { x }, { duration: 1, onComplete: resolve });
    });
    await move(initial.x - 80);
    await move(initial.x);
    assert.deepEqual(panelBounds(win), initial);
    assert.equal(win.getBounds().width, 462);
    movement.animateWindowPosition(win, { x: 0 });
    movement.cancelAnimation(win);
    assert.equal(movement.animationTimers.size, 0);
    assert.equal(movement.isAnimating, false);
});
