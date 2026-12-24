const { ipcRenderer } = require('electron');

ipcRenderer.on('guide:draw', (_, { box, text }) => {
    const [x1, y1, x2, y2] = box;
    const target = document.getElementById('target');
    const label = document.getElementById('label');
    const line = document.getElementById('line');
    const w = window.innerWidth;
    const h = window.innerHeight;
    const left = Math.max(4, Math.min(w - 18, x1 * w / 1000 - 4));
    const top = Math.max(4, Math.min(h - 18, y1 * h / 1000 - 4));
    const width = Math.min(w - left - 4, Math.max(14, (x2 - x1) * w / 1000 + 8));
    const height = Math.min(h - top - 4, Math.max(14, (y2 - y1) * h / 1000 + 8));
    Object.assign(target.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' });
    label.textContent = text ? 'Glass · Type here' : 'Glass · Next step';
    label.style.left = Math.max(4, Math.min(w - label.offsetWidth - 4, left)) + 'px';
    label.style.top = (top > 38 ? top - 34 : Math.min(h - 32, top + height + 8)) + 'px';
    line.hidden = !text;
    line.textContent = text || '';
    if (text) {
        const size = Math.max(12, Math.min(19, (height - 8) * .74));
        const start = Math.min(left + 3, w - 80);
        Object.assign(line.style, { fontSize: size + 'px', left: start + 'px',
            top: Math.min(h - size * 1.4 - 4, top + 4) + 'px', maxWidth: w - start - 4 + 'px' });
    }
});
