const { test } = require('node:test');
const assert = require('node:assert/strict');
const { discover, ModelCatalog } = require('../src/features/common/ai/modelCatalog');
const config = require('../src/features/common/config/models.json');

const page = body => ({ ok: true, json: async () => body });
const row = { provider: 'openai', api_key: 'test-key', selected_llm_model: 'gpt-4.1' };
const future = { llmModels: [{ id: 'gpt-9.2', name: 'New' }] };

test('separates text, speech, realtime and excludes incompatible models', async () => {
    const models = await discover('openai', 'test-key', '', async (url, opts) => {
        assert.equal(url, 'https://api.openai.com/v1/models');
        assert.equal(opts.headers.Authorization, 'Bearer test-key');
        return page({
            data: [
                'gpt-9.2',
                'gpt-9.2',
                'gpt-4o-transcribe',
                'gpt-realtime-mini',
                'gpt-live-transcribe',
                'gpt-4o-mini-tts',
                'gpt-4o-audio-preview',
                'gpt-image-1',
                'o3-deep-research',
                'text-embedding-3',
            ].map(id => ({ id })),
        });
    });
    assert.deepEqual(
        models.llmModels.map(m => m.id),
        ['gpt-9.2']
    );
    assert.deepEqual(
        models.sttModels.map(m => m.id),
        ['gpt-4o-transcribe']
    );
    assert.deepEqual(
        models.realtimeModels.map(m => m.id),
        ['gpt-realtime-mini']
    );
});

test('paginates Gemini and identifies bidirectional audio', async () => {
    const results = await discover('gemini', 'key', '', async url =>
        new URL(url).searchParams.has('pageToken')
            ? page({ models: [{ name: 'models/gemini-live', supportedGenerationMethods: ['bidiGenerateContent'] }] })
            : page({ models: [{ name: 'models/gemini-9', supportedGenerationMethods: ['generateContent'] }], nextPageToken: 'two' })
    );
    assert.equal(results.llmModels[0].id, 'gemini-9');
    assert.equal(results.sttModels[0].id, 'gemini-live');
});

test('reads streaming Deepgram models and stops cyclic Anthropic pages', async () => {
    const result = await discover('deepgram', 'k', '', async () =>
        page({
            stt: [
                { canonical_name: 'nova-4', streaming: true },
                { name: 'nova-3', streaming: false },
            ],
        })
    );
    assert.deepEqual(
        result.sttModels.map(m => m.id),
        ['nova-4']
    );
    await assert.rejects(
        discover('anthropic', 'k', '', async () =>
            page({
                data: [{ id: 'claude-test' }],
                last_id: 'cursor',
                has_more: true,
            })
        ),
        /pagination/
    );
});

test('deduplicates requests, keeps saved selection, falls back offline and isolates keys', async () => {
    const providers = structuredClone(config);
    let count = 0;
    const store = new Map();
    const catalog = new ModelCatalog(providers, store, { providers: { openai: { llmModels: ['custom', 'bad/path'] } } }, async () => {
        if (count++) throw Error('offline');
        return future;
    });
    await Promise.all([catalog.refresh(row), catalog.refresh(row)]);
    assert.equal(count, 1);
    assert.equal(await catalog.refresh(row), 'cached');
    assert.equal(await catalog.refresh(row, { force: true }), 'offline');
    assert.deepEqual(
        providers.openai.llmModels.map(m => m.id),
        ['custom', 'gpt-9.2', 'gpt-4.1']
    );
    assert.equal(JSON.stringify(store.get('openai')).includes(row.api_key), false);
    await catalog.refresh({ ...row, api_key: 'changed' });
    assert.ok(!providers.openai.llmModels.some(m => m.id === 'gpt-9.2'));
});

test('a late refresh cannot restore a disconnected account', async () => {
    let finish;
    const store = new Map();
    const catalog = new ModelCatalog(
        structuredClone(config),
        store,
        {},
        () =>
            new Promise(resolve => {
                finish = resolve;
            })
    );
    const refresh = catalog.refresh(row);
    catalog.clear('openai');
    finish(future);
    assert.equal(await refresh, 'discarded');
    assert.equal(store.size, 0);
});
