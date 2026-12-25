const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { connect, sessionConfig } = require('../src/features/common/ai/providers/realtime');
const { RealtimeSession, mix } = require('../src/features/listen/realtimeSession');

class Socket extends EventEmitter {
    static CONNECTING = 0;
    static OPEN = 1;
    constructor(url, options) {
        super();
        this.options = options;
        this.url = url;
        this.readyState = 1;
        Socket.client = this;
        this.frames = [];
    }
    send(data) {
        this.frames.push(JSON.parse(data));
    }
    close() {
        this.readyState = 3;
        this.emit('close');
    }
    receive(data) {
        this.emit('message', JSON.stringify(data));
    }
}

test('waits for acknowledgment, appends PCM and preserves answers when speech resumes', async () => {
    const ready = connect({ model: 'gpt-realtime', apiKey: 'test', instructions: 'Мой пресет' }, Socket);
    const socket = Socket.client;
    socket.emit('open');
    assert.equal(socket.url, 'wss://api.openai.com/v1/realtime?model=gpt-realtime');
    const config = socket.frames[0].session;
    assert.equal(config.type, 'realtime');
    assert.match(config.instructions, /Мой пресет/);
    assert.deepEqual(config.output_modalities, ['text']);
    assert.equal(config.audio.input.turn_detection.interrupt_response, false);
    assert.equal(config.audio.input.turn_detection.create_response, true);
    assert.equal(config.audio.input.format.rate, 24000);
    socket.receive({ type: 'session.updated' });
    const connection = await ready;
    connection.sendRealtimeInput('ABCD');
    assert.deepEqual(socket.frames[1], { type: 'input_audio_buffer.append', audio: 'ABCD' });
    connection.close();
    connection.sendRealtimeInput('ignored');
    assert.equal(socket.frames.length, 2);
});

test('changing the filter in a live session waits for confirmation and survives a rejected update', async () => {
    const ready = connect({ model: 'gpt-realtime-2', apiKey: 'test' }, Socket);
    const socket = Socket.client;
    socket.emit('open');
    socket.receive({ type: 'session.updated' });
    const connection = await ready;
    const disabled = connection.setNoiseFilter('off');
    assert.deepEqual(socket.frames.at(-1).session, { type: 'realtime', audio: { input: { noise_reduction: null } } });
    assert.equal(await connection.setNoiseFilter('far_field'), false);
    socket.receive({ type: 'session.updated', session: socket.frames.at(-1).session });
    assert.equal(await disabled, true);
    const rejected = connection.setNoiseFilter('near_field');
    socket.receive({ type: 'error', error: { event_id: socket.frames.at(-1).event_id } });
    assert.equal(await rejected, false);
    const retry = connection.setNoiseFilter('far_field');
    socket.receive({ type: 'session.updated', session: socket.frames.at(-1).session });
    assert.equal(await retry, true);
    const cancelled = connection.setNoiseFilter('off');
    connection.close();
    assert.equal(await cancelled, false);
});

test('Realtime config separates reasoning, noise filtering and speech transcription', () => {
    for (const model of ['gpt-realtime-2', 'gpt-realtime-2.1', 'gpt-realtime-2-2026-05-07']) {
        for (const effort of ['minimal', 'low', 'medium', 'high', 'xhigh']) {
            const config = sessionConfig({ model, reasoningEffort: effort, noiseReduction: 'far_field' });
            assert.deepEqual(config.reasoning, { effort });
            assert.deepEqual(config.audio.input.noise_reduction, { type: 'far_field' });
            assert.equal(config.audio.input.turn_detection.interrupt_response, false);
        }
    }
    const defaults = sessionConfig({ model: 'gpt-realtime-2' });
    assert.deepEqual(defaults.reasoning, { effort: 'low' });
    assert.deepEqual(defaults.audio.input.noise_reduction, { type: 'near_field' });
    const legacy = sessionConfig({ model: 'gpt-realtime', reasoningEffort: 'high', noiseReduction: 'off' });
    assert.equal(legacy.reasoning, undefined);
    assert.equal(legacy.audio.input.noise_reduction, null);
    const stt = sessionConfig({ model: 'gpt-4o-transcribe', transcribe: true, reasoningEffort: 'high', noiseReduction: 'far_field' });
    assert.equal(stt.reasoning, undefined);
    assert.equal(stt.audio.input.noise_reduction, undefined);
});

test('only question presets use low-eagerness semantic detection and require an answer marker', () => {
    for (const options of [{}, { instructions: 'Live answers', questionsOnly: true }]) {
        const config = sessionConfig({ model: 'gpt-realtime', manualResponses: true, ...options });
        assert.deepEqual(config.audio.input.turn_detection, {
            type: 'semantic_vad', eagerness: 'low', interrupt_response: false, create_response: false,
        });
        assert.match(config.instructions, /\[ANSWER\]/);
        assert.doesNotMatch(config.instructions, /immediately/);
    }
    for (const options of [{ instructions: 'Comment on statements' }, { transcribe: true }]) {
        const config = sessionConfig({ model: 'gpt-realtime', ...options });
        assert.equal(config.audio.input.turn_detection.type, 'server_vad');
        assert.equal(config.audio.input.turn_detection.silence_duration_ms, 600);
        assert.doesNotMatch(config.instructions || '', /\[ANSWER\]/);
    }
});

test('question mode hides chatter and markers, then finishes a streamed answer as speech resumes', async t => {
    const updates = [], working = [];
    const session = new RealtimeSession(x => updates.push(x), assert.fail, assert.fail, x => working.push(x));
    t.after(() => session.close());
    const ready = session.start({ model: 'gpt-realtime' }, Socket);
    const socket = Socket.client;
    socket.emit('open');
    socket.receive({ type: 'session.updated' });
    await ready;
    for (const [id, pieces] of [
        ['a', ['  [Sk', 'ip]', ' not a question']],
        ['b', ['Hello!']],
        ['c', ['[AN', 'SWER]', ' First', ' answer.']],
    ]) {
        socket.receive({ type: 'input_audio_buffer.speech_started', item_id: id });
        socket.receive({ type: 'input_audio_buffer.committed', item_id: id });
        socket.receive({ type: 'response.created', response: { id } });
        for (const delta of pieces) {
            socket.receive({ type: 'response.output_text.delta', response_id: id, delta });
            if (delta === ' First') socket.receive({ type: 'input_audio_buffer.speech_started', item_id: 'd' });
        }
        socket.receive({ type: 'response.done', response: { id, status: 'completed' } });
        await new Promise(resolve => setImmediate(resolve));
    }
    assert.deepEqual(updates.map(x => x.text), ['First', 'First answer.', 'First answer.']);
    assert.deepEqual(updates.at(-1), { id: 'c', done: true, text: 'First answer.' });
    assert.deepEqual(working.filter(Boolean), []);
    for (let i = 0; i < 13; i++) session.tick();
    assert.equal(socket.frames.filter(x => x.type === 'input_audio_buffer.append').length, 13);
    socket.receive({ type: 'input_audio_buffer.speech_stopped', item_id: 'd' });
    const count = socket.frames.length;
    session.tick();
    assert.equal(socket.frames.length, count);
});

test('clearing either input drops queued audio, finishes the speech turn and stops sending silence', () => {
    const session = new RealtimeSession();
    const sent = [];
    session.connection = { sendRealtimeInput: data => sent.push(data), close() {} };
    const mic = Buffer.alloc(4800, 5).toString('base64');
    const system = Buffer.alloc(4800, 9).toString('base64');
    for (const muted of ['mic', 'system']) {
        session.push('mic', mic);
        session.push('system', system);
        session.clearInput(muted);
        session.tick();
        assert.equal(sent.at(-1), muted === 'mic' ? system : mic);
    }
    for (let i = 0; i < 50; i++) session.tick();
    assert.equal(sent.length, 9);
    assert.ok(sent.slice(2).every(data => data === Buffer.alloc(4800).toString('base64')));
    session.push('system', system);
    session.tick();
    assert.equal(sent.at(-1), system);
    session.close();
});

test('supports transcription separately, connection failures and cancellation', async () => {
    const config = sessionConfig({ transcribe: true, model: 'gpt-4o-transcribe', language: 'ru' });
    assert.equal(config.type, 'transcription');
    assert.equal(config.audio.input.transcription.language, 'ru');
    assert.equal(config.output_modalities, undefined);
    const failed = connect({}, Socket);
    Socket.client.receive({ type: 'error', error: { code: 'invalid_api_key' } });
    await assert.rejects(failed, /invalid_api_key/);
    const stop = new AbortController();
    const pending = connect({ signal: stop.signal }, Socket);
    stop.abort();
    await assert.rejects(pending, /cancelled/);
    assert.equal(Socket.client.readyState, 3);
});

test('Realtime search is scoped to an enabled turn and sends only a short query to the search model', async t => {
    const answers = [], requests = [], work = [];
    const session = new RealtimeSession(x => answers.push(x), assert.fail, assert.fail, value => work.push(value));
    t.after(() => session.close());
    t.mock.method(global, 'fetch', async (_, init) => {
        requests.push(JSON.parse(init.body));
        return Response.json({ output: [{ type:'message', content:[{ type:'output_text', text:'The release is available.',
            annotations:[{ type:'url_citation', url:'https://docs.example.org/release' }] }] }] });
    });
    const ready = session.start({ model:'gpt-realtime', apiKey:'test' }, Socket);
    const socket = Socket.client;
    socket.emit('open');
    socket.receive({type:'session.updated'});
    await ready;
    const start = id => {
        socket.receive({type:'input_audio_buffer.committed', item_id:id});
        socket.receive({type:'response.created', response:{id}});
        return socket.frames.at(-1).response;
    };
    const finish = async id => {
        socket.receive({type:'response.done', response:{id, status:'completed',output:[
            {type:'function_call',name:'search_web',arguments:JSON.stringify({query:'Public release date?'})},
        ]}});
        await new Promise(resolve => setImmediate(resolve));
    };
    assert.equal(start('off').tools, undefined);
    await finish('off');
    assert.equal(requests.length, 0);
    assert.ok(session.setSearch(true));
    const enabled = start('on');
    assert.equal(enabled.tools[0].name, 'search_web');
    assert.equal(enabled.conversation, 'none');
    await finish('on');
    assert.equal(requests.length, 1);
    assert.deepEqual(requests[0].input.at(-1).content, [{type:'input_text', text:'Public release date?'}]);
    assert.equal(answers[0].sources[0].label, 'docs.example.org');
    assert.equal(answers[0].id, 'on');
    assert.equal(work.at(-1), '');
    start('cancelled');
    session.setSearch(false);
    await finish('cancelled');
    assert.equal(requests.length, 1);
    assert.equal(answers.length, 1);
});

test('mixes signed PCM with clipping protection and bounds queue latency', () => {
    const frame = Buffer.alloc(4800);
    frame.writeInt16LE(32000);
    frame.writeInt16LE(-32000, 2);
    assert.equal(mix(frame, frame).readInt16LE(), 32767);
    assert.equal(mix(frame, frame).readInt16LE(2), -32768);
    assert.equal(mix(undefined, frame), frame);
    const session = new RealtimeSession();
    for (let n = 0; n < 20; n++) session.push('mic', frame.toString('base64'));
    assert.equal(session.queues.mic.length, 5);
    session.close();
    assert.equal(session.queues.mic.length, 0);
});

test('suppresses unneeded comments and completes an answer over subsequent speech', () => {
    const updates = [];
    const session = new RealtimeSession(answer => updates.push(answer), assert.fail);
    for (const [id, parts] of [
        ['a', ['[S', 'KIP]']],
        ['skip', [' [sk', 'ip]', '.']],
        ['b', ['Yes', ', it works.']],
    ]) {
        session.handle({ type: 'response.created', response: { id } });
        for (const delta of parts) {
            session.handle({ type: 'response.output_text.delta', response_id: id, delta });
            session.handle({ type: 'input_audio_buffer.speech_started' });
        }
        session.handle({ type: 'response.done', response: { id, status: 'completed' } });
    }
    assert.equal(updates.length, 3);
    assert.deepEqual(updates.at(-1), { id: 'b', text: 'Yes, it works.', done: true });
    session.close();
});
