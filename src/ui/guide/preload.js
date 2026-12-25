const { ipcRenderer } = require('electron');

function applyDisplay({ theme, transparency: { background, text, icons } }) {
    document.documentElement.dataset.theme = theme;
    const style = document.documentElement.style;
    style.setProperty('--background-strength', (100 - background) + '%');
    style.setProperty('--text-strength', (100 - text) + '%');
    style.setProperty('--icons-strength', (100 - icons) + '%');
}

let display;
ipcRenderer.on('display:changed', (_, value) => {
    display = value;
    if (document.documentElement) applyDisplay(value);
});
ipcRenderer.invoke('display:get').then(value => {
    display ??= value;
    if (document.documentElement) applyDisplay(display);
});
window.addEventListener('DOMContentLoaded', () => { if (display) applyDisplay(display); }, { once: true });

ipcRenderer.on('guide:draw', (_, { box, text, font, darkText }) => {
    const [x1, y1, x2, y2] = box;
    const target = document.getElementById('target');
    const label = document.getElementById('label');
    const line = document.getElementById('line');
    const w = window.innerWidth;
    const h = window.innerHeight;
    target.hidden = label.hidden = !!text;
    line.hidden = !text;
    line.textContent = text || '';
    if (text) {
        const size = Math.max(12, Math.min(22, Math.round((y2 - y1) * h / 1000 * .74)));
        const x = Math.round(x1 * w / 1000);
        const center = (y1 + y2) * h / 2000;
        line.classList.toggle('sans', font === 'sans');
        line.classList.toggle('dark', !!darkText);
        Object.assign(line.style, {
            left: x + 'px',
            top: Math.max(0, Math.min(Math.round(center - size * .625), Math.floor(h - size * 1.25))) + 'px',
            fontSize: size + 'px',
            maxWidth: Math.max(0, w - x) + 'px',
        });
        return;
    }
    const left = Math.max(4, Math.min(w - 18, x1 * w / 1000 - 4));
    const top = Math.max(4, Math.min(h - 18, y1 * h / 1000 - 4));
    const width = Math.min(w - left - 4, Math.max(14, (x2 - x1) * w / 1000 + 8));
    const height = Math.min(h - top - 4, Math.max(14, (y2 - y1) * h / 1000 + 8));
    Object.assign(target.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' });
    label.style.left = Math.max(4, Math.min(w - label.offsetWidth - 4, left)) + 'px';
    label.style.top = (top > 38 ? top - 34 : Math.min(h - 32, top + height + 8)) + 'px';
});
