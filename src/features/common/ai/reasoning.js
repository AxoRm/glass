const levels = ['low', 'medium', 'high'];
const extended = [...levels, 'xhigh'];
const realtime = ['minimal', ...extended];
const maximum = [...extended, 'max'];
const labels = {
    none: 'None', minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Maximum',
};

function baseModel(model) {
    return typeof model === 'string' ? model.toLowerCase().replace(/-\d{4}-\d{2}-\d{2}$/, '') : '';
}

function textLevels(model) {
    const id = baseModel(model);
    if (/^gpt-5(-mini|-nano)?$/.test(id)) return ['minimal', ...levels];
    if (id === 'gpt-5-pro') return ['high'];
    if (id === 'gpt-5.1') return ['none', ...levels];
    if (/^gpt-5\.[245]-pro$/.test(id)) return ['medium', 'high', 'xhigh'];
    if (/^gpt-5\.[245](-mini|-nano)?$/.test(id)) return ['none', ...extended];
    if (/^gpt-6(\.1-terra|-luna)$/.test(id)) return ['none', ...maximum];
    if (/^gpt-6(\.\d+)?-(astra|sol)$/.test(id)) return maximum;
    if (/^(o1|o3|o3-mini|o4-mini)$/.test(id)) return levels;
    return [];
}

function realtimeLevels(model) {
    return /^gpt-realtime-2(\.\d+)?$/.test(baseModel(model)) ? realtime : [];
}

function normalizeEffort(value) {
    const key = typeof value === 'string' ? value.trim().toLowerCase().replace(/^x[- _]high$/, 'xhigh') : '';
    return Object.hasOwn(labels, key) ? key : 'medium';
}

function resolveEffort(choices, value, fallback = 'medium') {
    if (!choices.length) return undefined;
    if (choices.includes(value)) return value;
    if (value === 'none' || value === 'minimal') return choices[0];
    if (value === 'max' || value === 'xhigh') return choices.at(-1);
    return choices.includes(fallback) ? fallback : choices[0];
}

module.exports = { labels, textLevels, realtimeLevels, normalizeEffort, resolveEffort };
