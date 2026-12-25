const defaults = {
    dark: { surface: '#151822', accent: '#abf2da', field: '#282d3b' },
    light: { surface: '#fbfcfd', accent: '#08604e', field: '#ffffff' },
};

function validColors(colors) {
    return !!colors && Object.keys(colors).length === 2 && Object.keys(defaults).every(theme => {
        const pair = colors[theme];
        return pair && typeof pair === 'object' && !Array.isArray(pair) &&
            Object.entries(pair).every(([key, value]) => ['accent', 'field'].includes(key) &&
                typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value));
    });
}

const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = values => '#' + values.map(value => Math.round(value).toString(16).padStart(2, '0')).join('');

function blend(color, background, opacity) {
    const base = rgb(background);
    return hex(rgb(color).map((value, i) => value * opacity + base[i] * (1 - opacity)));
}

function luminance(color) {
    const [r, g, b] = rgb(color).map(value => value / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
}

function contrast(a, b) {
    const x = luminance(a), y = luminance(b);
    return (Math.max(x,y) + .05) / (Math.min(x,y) + .05);
}

function ink(background) {
    return contrast(background, '#000000') >= contrast(background, '#ffffff') ? '#000000' : '#ffffff';
}

function label(color, surface) {
    const target = ink(surface);
    for (let i = 0; i <= 20; i++) {
        const candidate = blend(target, color, i / 20);
        if (contrast(candidate, surface) >= 4.5) return candidate;
    }
    return target;
}

function paint(theme, colors, { controls }) {
    const base = defaults[theme];
    const { accent, field } = colors[theme];
    const opacity = 1 - controls / 100;
    const onAccent = accent || controls ? ink(blend(accent || base.accent, base.surface, opacity)) : null;
    const onField = field ? ink(blend(field, base.surface, opacity)) : null;
    return {
        accent, field,
        'on-accent': onAccent,
        'on-field': onField,
        'accent-label': accent && label(accent, base.surface),
        'accent-hover': accent && blend(onAccent === '#ffffff' ? '#000000' : '#ffffff', accent, .12),
        'field-hover': field && blend(onField === '#ffffff' ? '#000000' : '#ffffff', field, .12),
    };
}

module.exports = { paint, defaults, validColors, contrast, blend };
