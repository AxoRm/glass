const { HttpsProxyAgent } = require('https-proxy-agent');
const { createHash } = require('node:crypto');

const sources = {
    openai: {
        url: 'https://api.openai.com/v1/models',
        headers: key => ({ Authorization: 'Bearer ' + key }),
        parse(item) {
            const id = item.id;
            if (/^(gpt-realtime(?:-mini|-\d+(?:\.\d+)?)?(?:-\d{4}-\d\d-\d\d)?|gpt-4o(?:-mini)?-realtime-preview(?:-\d{4}-\d\d-\d\d)?)$/.test(id))
                return ['realtimeModels', id];
            if (id === 'gpt-live-transcribe') return;
            if (/^gpt-[\w.-]+-transcribe(?:-\d{4}-\d\d-\d\d)?$/.test(id)) return ['sttModels', id];
            if (
                !/^(gpt-\d|o\d)/.test(id) ||
                /audio|realtime|image|tts|transcribe|search|codex|deep-research|instruct|chat-latest|moderation/.test(id)
            )
                return;
            return ['llmModels', id];
        },
    },
    anthropic: {
        url: 'https://api.anthropic.com/v1/models',
        headers: key => ({ 'x-api-key': key, 'anthropic-version': '2023-06-01' }),
        parse: item => /^claude-/.test(item.id) && ['llmModels', item.id, item.display_name],
    },
    gemini: {
        url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',
        headers: key => ({ 'x-goog-api-key': key }),
        parse(item) {
            const id = item.name?.replace(/^models\//, '');
            if (!/^gemini-/.test(id)) return;
            const methods = item.supportedGenerationMethods || [];
            if (methods.includes('bidiGenerateContent')) return ['sttModels', id, item.displayName];
            if (!methods.includes('generateContent') || /image|tts|audio|robotics|embedding|live/.test(id)) return;
            return ['llmModels', id, item.displayName];
        },
    },
    deepgram: {
        url: 'https://api.deepgram.com/v1/models',
        headers: key => ({ Authorization: 'Token ' + key }),
        parse(item) {
            const id = item.canonical_name || item.name;
            if (/^nova-\d/.test(id) && item.streaming !== false) return ['sttModels', id];
        },
    },
};

const validId = id => typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/.test(id) && !id.endsWith('-glass');
const unique = list => [...new Map(list.map(m => [m.id, m])).values()];
const types = ['llmModels', 'sttModels', 'realtimeModels'];

async function discover(provider, key, proxyUrl = '', request = require('node-fetch')) {
    const source = sources[provider];
    const url = new URL(source.url);
    const signal = AbortSignal.timeout(12000);
    const options = { headers: source.headers(key), redirect: 'error', signal, size: 4000000 };
    if (provider === 'openai' && proxyUrl) options.agent = new HttpsProxyAgent(proxyUrl);
    const result = { llmModels: [], sttModels: [], realtimeModels: [] };
    const seen = new Set();

    for (;;) {
        if (seen.has(url.href) || seen.size >= 30) throw new Error('Invalid model pagination');
        seen.add(url.href);
        const response = await request(url.href, options);
        if (!response.ok) throw new Error('Model list unavailable (HTTP ' + response.status + ')');
        const page = await response.json();
        const rows = provider === 'gemini' ? page.models : provider === 'deepgram' ? page.stt : page.data;
        if (!Array.isArray(rows)) throw new Error('Invalid model list');
        for (const row of rows) {
            if (!row || typeof row !== 'object') continue;
            const model = source.parse(row);
            if (!model || !validId(model[1])) continue;
            const [type, id, label] = model;
            const name = typeof label === 'string' && label.trim() ? label.trim().slice(0, 100) : id;
            result[type].push({ id, name });
        }
        if (provider === 'gemini' && page.nextPageToken) {
            url.searchParams.set('pageToken', page.nextPageToken);
        } else if (page.has_more && page.last_id) {
            url.searchParams.set(provider === 'anthropic' ? 'after_id' : 'after', page.last_id);
        } else {
            if (page.has_more) throw new Error('Missing model cursor');
            break;
        }
    }
    for (const type of types) result[type] = unique(result[type]);
    if (!types.some(t => result[t].length)) throw new Error('No compatible models found');
    return result;
}

class ModelCatalog {
    constructor(providers, store, config = {}, load = discover) {
        this.providers = providers;
        this.store = store;
        this.load = load;
        this.config = config || {};
        this.ttl = Math.min(168, Math.max(1, Number(this.config.refreshHours) || 24)) * 3600000;
        this.pending = new Map();
        this.defaults = {};
        for (const id of Object.keys(sources)) {
            this.defaults[id] = { ...providers[id] };
        }
    }

    apply(provider, models, settings) {
        for (const type of types) {
            const defaults = this.defaults[provider][type];
            if (!defaults?.length) continue;
            const custom = this.config.providers?.[provider]?.[type];
            const extra = Array.isArray(custom) ? custom.filter(validId).map(id => ({ id, name: id })) : [];
            const remote = models?.[type];
            let list = defaults;
            if (Array.isArray(remote)) {
                const known = defaults.filter(d => remote.some(m => m.id === d.id));
                list = [...known, ...remote.filter(m => !known.some(d => d.id === m.id))];
            }
            list = unique([...extra, ...list]);
            const selected = type === 'llmModels' ? settings.selected_llm_model : type === 'sttModels' ? settings.selected_stt_model : null;
            if (validId(selected) && !list.some(m => m.id === selected)) {
                list.push({ id: selected, name: selected + ' (saved)' });
            }
            this.providers[provider][type] = list;
        }
    }

    save(settings, models) {
        const { provider, api_key: key } = settings;
        this.pending.delete(provider);
        const fingerprint = createHash('sha256').update(key).digest('hex');
        this.store.set(provider, { fingerprint, models, time: Date.now() });
        this.apply(provider, models, settings);
    }

    clear(provider) {
        if (!Object.hasOwn(sources, provider)) return;
        this.pending.delete(provider);
        this.store.delete(provider);
        this.apply(provider, null, {});
    }

    async refresh(settings, { force = false, proxy = '' } = {}) {
        const { provider, api_key: key } = settings;
        if (!Object.hasOwn(sources, provider) || !key) return;
        const fingerprint = createHash('sha256').update(key).digest('hex');
        const cached = this.store.get(provider);
        const entry = cached?.fingerprint === fingerprint ? cached : null;
        this.apply(provider, entry?.models, settings);
        if (!force && entry && Date.now() - entry.time < this.ttl) return 'cached';
        const pending = this.pending.get(provider);
        if (pending?.fingerprint === fingerprint) return pending.promise;
        const task = { fingerprint };
        this.pending.set(provider, task);
        task.promise = this.load(provider, key, proxy)
            .then(models => {
                if (this.pending.get(provider) !== task) return 'discarded';
                this.save(settings, models);
                return 'updated';
            })
            .catch(() => 'offline')
            .finally(() => {
                if (this.pending.get(provider) === task) this.pending.delete(provider);
            });
        return task.promise;
    }
}

module.exports = { ModelCatalog, discover, sources };
