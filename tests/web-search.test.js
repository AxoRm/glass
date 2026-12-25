const assert = require('node:assert/strict');
const test = require('node:test');
const { searchWeb, citations, canSearch } = require('../src/features/common/ai/webSearch');
const { createLLM } = require('../src/features/common/ai/factory');

const config = { apiKey:'test', provider:'openai', model:'gpt-5.4', signal:new AbortController().signal };
const messages = [{ role:'system', content:'Reply in two sentences.' }, { role:'user', content:[
    { type:'text', text:'Where is the documentation?' },
    { type:'image_url', image_url:{ url:'data:image/jpeg;base64,abc' } },
] }];
const ref = { type:'url_citation', url:'https://docs.example.org/page', title:'Documentation' };
const result = { output:[{ type:'web_search_call', status:'completed' }, { type:'message',
    content:[{ type:'output_text', text:'Here it is.', annotations:[ref] }] }] };

test('Only supported providers offer search, without any implicit cloud fallback', async () => {
    for (const [provider, model] of [['device','gpt-5.4'], ['ollama','gpt-4o'], ['openai','gpt-4.1-nano'], ['openai','gpt-realtime'], ['openai-glass','gpt-5.4-glass']]) {
        const options = { ...config, provider, model };
        assert.equal(canSearch(options), false);
        await assert.rejects(searchWeb(options, messages), /requires/);
    }
    assert.equal(canSearch({ ...config, apiKey:'' }), false);
    assert.equal(canSearch({ ...config, model:'gpt-4.1-mini' }), true);
    assert.equal(canSearch({ ...config, provider:'anthropic', model:'claude-sonnet-4-5' }), true);
});

test('Links are deduplicated and only HTTPS source annotations become clickable', () => {
    assert.deepEqual(citations({ content:[{ citations:[
        ref, ref, { ...ref, url:'javascript:alert(1)' }, { ...ref, url:'file:///tmp/text' },
        { ...ref, url:'https://example.com@evil.example/path' }, { ...ref, type:'fake' },
    ] }] }), [{ label:'docs.example.org', url:ref.url, title:ref.title }]);
});

test('Search is opt-in, keeps screenshots and supports source annotations', async t => {
    const requests = [];
    t.mock.method(global, 'fetch', async (_url, init) => {
        requests.push(JSON.parse(init.body));
        return Response.json(result);
    });
    await createLLM('openai', config).chat(messages);
    assert.equal(requests[0].tools, undefined);
    const answer = await searchWeb(config, messages);
    assert.deepEqual(requests[1].tools, [{ type:'web_search' }]);
    assert.equal(requests[1].tool_choice, 'required');
    assert.equal(requests[1].store, false);
    assert.equal(requests[1].input[1].content[1].image_url, messages[1].content[1].image_url.url);
    assert.equal(answer.text, 'Here it is.');
    assert.equal(answer.sources[0].url, ref.url);
    assert.equal(messages[0].content, 'Reply in two sentences.');
});

test('Ask reports missing sources instead of falling back to an ungrounded answer', async t => {
    const fetch = t.mock.method(global, 'fetch', async () => Response.json({output_text:'Uncited'}));
    await assert.rejects(searchWeb(config, messages), /No web sources/);
    assert.equal(fetch.mock.callCount(), 1);
    await assert.rejects(searchWeb({...config, signal:AbortSignal.abort()}, messages), /abort/i);
    assert.equal(fetch.mock.callCount(), 1);
});

test('Anthropic reads cited text after the tool result and preserves the screenshot', async t => {
    const sdk = require('@anthropic-ai/sdk');
    let body;
    const client = new sdk.Anthropic({apiKey:'test'});
    t.mock.method(Object.getPrototypeOf(client.messages), 'create', async input => {
        body = input;
        return {content:[
            {type:'server_tool_use', name:'web_search'},
            {type:'web_search_tool_result', content:[]},
            {type:'text', text:'See the docs.', citations:[{...ref, type:'web_search_result_location'}]},
        ]};
    });
    const answer = await searchWeb({ ...config, provider:'anthropic',model:'claude-sonnet-4-5' }, messages);
    assert.equal(body.tools[0].name, 'web_search');
    assert.equal(body.messages[0].content[1].source.data, 'abc');
    assert.equal(answer.text, 'See the docs.');
    assert.equal(answer.sources[0].label, 'docs.example.org');
});
