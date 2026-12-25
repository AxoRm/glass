const sizes = new WeakMap();
const positions = new WeakMap();

function rememberPanelSize(win, { width, height }) {
    sizes.set(win, { width, height });
}

function setPanelBounds(win, bounds) {
    win.setBounds(bounds);
    const { x, y } = win.getBounds();
    if (Math.abs(bounds.x - x) <= 1 && Math.abs(bounds.y - y) <= 1) {
        positions.set(win, { x, y, targetX: bounds.x, targetY: bounds.y });
    } else {
        positions.delete(win);
    }
}

function panelBounds(win) {
    const bounds = { ...win.getBounds(), ...sizes.get(win) };
    const position = positions.get(win);
    if (position && position.x === bounds.x && position.y === bounds.y) {
        bounds.x = position.targetX;
        bounds.y = position.targetY;
    } else {
        positions.delete(win);
    }
    return bounds;
}

function beginPanelDrag(win, anchor) {
    const initial = panelBounds(win);
    let last = initial;
    return point => {
        const x = initial.x + point.x - anchor.x;
        const y = initial.y + point.y - anchor.y;
        if (x === last.x && y === last.y) return;
        last = { ...initial, x, y };
        setPanelBounds(win, last);
    };
}

module.exports = { rememberPanelSize, panelBounds, setPanelBounds, beginPanelDrag };
