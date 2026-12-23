const { test } = require('node:test');
const assert = require('node:assert/strict');
const { textLevels, realtimeLevels, normalizeEffort, resolveEffort } = require('../src/features/common/ai/reasoning');
const { createLLM, createStreamingLLM } = require('../src/features/common/ai/providers/openai');

test('reasoning choices follow the model including dated versions and saved preferences', () => {
    assert.deepEqual(textLevels('gpt-5-mini-2025-08-07'), ['minimal', 'low', 'medium', 'high']);
    assert.deepEqual(textLevels('gpt-5.1'), ['none', 'low', 'medium', 'high']);
    assert.deepEqual(textLevels('gpt-5.4-mini'), ['none', 'low', 'medium', 'high', 'xhigh']);
    assert.deepEqual(textLevels('gpt-5.4-pro'), ['medium', 'high', 'xhigh']);
    assert.deepEqual(textLevels('gpt-6.3-astra'), ['low', 'medium', 'high', 'xhigh', 'max']);
    assert.deepEqual(textLevels('gpt-6.1-terra'), ['none', 'low', 'medium', 'high', 'xhigh', 'max']);
    assert.deepEqual(textLevels('o3-mini'), ['low', 'medium', 'high']);
    assert.deepEqual(textLevels('gpt-4.1-mini'), []);
    assert.deepEqual(textLevels('gpt-realtime-2'), []);
    assert.deepEqual(realtimeLevels('gpt-realtime-2.1'), ['minimal', 'low', 'medium', 'high', 'xhigh']);
    assert.deepEqual(realtimeLevels('gpt-realtime-mini'), []);
    assert.equal(normalizeEffort('X-high'), 'xhigh');
    assert.equal(normalizeEffort('minimal'), 'minimal');
    assert.equal(normalizeEffort('constructor'), 'medium');
    assert.equal(resolveEffort(textLevels('gpt-5'), 'none'), 'minimal');
    assert.equal(resolveEffort(textLevels('gpt-5.4'), 'minimal'), 'none');
    assert.equal(resolveEffort(textLevels('gpt-5.1'), 'xhigh'), 'high');
    assert.equal(resolveEffort(textLevels('gpt-5-pro'), 'low'), 'high');
});

test('Ask and summary use only the displayed effort and supported sampling parameters', async t => {
    let payload;
    t.mock.method(global, 'fetch', async (_, options) => {
        payload = JSON.parse(options.body);
        return new Response(JSON.stringify({ output_text: 'ok' }));
    });
    for (const [model, level, expected] of [
        ['gpt-5', 'none', 'minimal'],
        ['gpt-5-mini', 'minimal', 'minimal'],
        ['gpt-5.1', 'xhigh', 'high'],
        ['gpt-5.4', 'xhigh', 'xhigh'],
        ['gpt-5.4', 'none', 'none'],
        ['gpt-6.3-astra', 'max', 'max'],
        ['o4-mini', 'low', 'low'],
        ['gpt-4.1', 'high', undefined],
    ]) {
        const options = { model, apiKey: 'test', reasoningEffort: level, background: false };
        for (const client of [createLLM(options).chat, createStreamingLLM(options).streamChat]) {
            await client([{ role: 'user', content: 'Test' }]);
            assert.deepEqual(payload.reasoning, expected ? { effort: expected } : undefined);
            assert.equal(payload.temperature, expected ? undefined : 0.7);
        }
    }
});
