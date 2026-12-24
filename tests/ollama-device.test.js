const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');

test('local discovery, starter download and image answers use loopback only', async t => {
    const calls = [];
    let running = true;
    const fetch = require('node-fetch');
    const original = require.cache[require.resolve('node-fetch')];
    const sdk = require.cache[require.resolve('@lmstudio/sdk')];
    require.cache[require.resolve('@lmstudio/sdk')] = { exports: { LMStudioClient: class {
        constructor() { this.system = { listDownloadedModels: async () => [] }; }
    } } };
    t.after(() => {
        original.exports = fetch;
        if (sdk) require.cache[require.resolve('@lmstudio/sdk')] = sdk;
        else delete require.cache[require.resolve('@lmstudio/sdk')];
    });
    original.exports = async (url, { method, body, redirect }) => {
        const input = body && JSON.parse(body);
        const route = url.split('/').pop();
        calls.push({ url, route, redirect, input, method });
        if (!running) throw new Error('Connection refused');
        const result = value => ({ ok: true, json: async () => value });
        if (route === 'tags') return result({ models: [
            { name: 'gemma3:4b' }, { name: 'broken' }, { name: 'text' }, { name: 'no:cloud' },
            { name: 'remote', remote_host: 'other' }, { name: 'link' },
        ] });
        if (route === 'show') {
            if (input.model === 'broken') return { ok: false };
            if (input.model === 'link') return result({ remote_model: 'remote', capabilities: ['completion'] });
            return result({ capabilities: input.model === 'text' ? ['completion'] : ['completion', 'vision'] });
        }
        const json = (rows) => {
            const bytes = Buffer.from(rows.map(row => JSON.stringify(row)).join('\n'));
            return { ok: true, body: Readable.from([...bytes].map(byte => Buffer.from([byte]))) };
        };
        if (route === 'chat') return json([{ message: { content: 'Привет' } }, { message: { content: '!' } }]);
        if (route === 'pull') return json([{ total: 100, completed: 62 }, { status: 'success' }]);
        throw new Error('Unexpected request');
    };
    const { discoverDeviceModels, createLLM, downloadStarter } = require('../src/features/common/ai/providers/device');
    const devices = await discoverDeviceModels();
    assert.equal(devices.ollama, true);
    assert.deepEqual(devices.models.map(model => [model.id, model.vision]), [['ollama:gemma3:4b', true], ['ollama:text', false]]);
    const progress = [];
    await downloadStarter(value => progress.push(value));
    assert.deepEqual(progress, [62]);
    assert.equal(calls.find(c => c.route === 'pull').input.model, 'gemma3:4b');
    const input = [{ role: 'user', content: [
        { type: 'text', text: 'Question' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,YQ==' } },
    ] }];
    const llm = createLLM({ model: 'ollama:gemma3:4b' });
    assert.equal((await llm.chat(input)).content, 'Привет!');
    assert.deepEqual(calls.at(-1).input.messages[0], { role: 'user', content: 'Question', images: ['YQ=='] });
    await assert.rejects(createLLM({ model: 'ollama:text' }).chat(input), /text-only/);
    await assert.rejects(createLLM({ model: 'ollama:no:cloud' }).chat(input), /no longer available locally/);
    running = false;
    await assert.rejects(llm.chat(input), /Start Ollama/);
    assert.equal(calls.filter(c => c.route === 'chat').length, 1);
    assert.ok(calls.every(c => c.url.startsWith('http://127.0.0.1:11434/api/') && c.redirect === 'error'));
});
