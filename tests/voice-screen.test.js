const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { setImmediate: nextTurn } = require('node:timers/promises');
const { WebSocket, WebSocketServer } = require('ws');
const { QuestionQueue } = require('../src/features/listen/questionQueue');
const { RealtimeSession } = require('../src/features/listen/realtimeSession');
const { supportsScreen } = require('../src/features/common/ai/providers/realtime');
const { to16k, speech, WhisperSTTSession } = require('../src/features/common/ai/providers/whisper');
const { localStudioModels, answer } = require('../src/features/common/ai/providers/device');

test('only image-capable Realtime models offer screenshots', () => {
    for (const id of ['gpt-realtime', 'gpt-realtime-mini', 'gpt-realtime-2', 'gpt-realtime-2.1', 'gpt-realtime-2025-08-28']) {
        assert.equal(supportsScreen(id), true);
    }
    for (const id of ['gpt-realtime-whisper', 'gpt-realtime-translate', 'gpt-4o-realtime-preview', undefined]) {
        assert.equal(supportsScreen(id), false);
    }
});

test('screen confirmation binds one photo to the original audio, including a late refinement', { timeout: 9000 }, async t => {
    const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    const output = [], errors = [], sent = [];
    const session = new RealtimeSession(r => output.push(r), e => errors.push(e), e => errors.push(e));
    t.after(() => {
        session.close();
        for (const c of server.clients) c.terminate();
        server.close();
    });
    await once(server, 'listening');
    class LocalSocket extends WebSocket {
        constructor() { super('ws://127.0.0.1:' + server.address().port); }
    }
    const connected = once(server, 'connection');
    const ready = session.start({ model: 'gpt-realtime-2', instructions: 'Be concise.' }, LocalSocket);
    const [peer] = await connected;
    const event = data => peer.send(JSON.stringify(data));
    const receive = async () => JSON.parse((await once(peer, 'message'))[0]);
    const setup = await receive();
    assert.equal(setup.session.audio.input.turn_detection.create_response, false);
    assert.equal(setup.session.audio.input.turn_detection.interrupt_response, false);
    assert.match(setup.session.instructions, /Be concise/);
    event({ type: 'session.updated' });
    await ready;
    const until = async check => {
        for (let n = 0; n < 180 && !check(); n++) await new Promise(resolve => setTimeout(resolve, 10));
        assert.ok(check());
    };
    peer.on('message', raw => sent.push(JSON.parse(raw)));
    const start = item_id => event({ type: 'input_audio_buffer.speech_started', item_id });
    const commit = item_id => event({ type: 'input_audio_buffer.committed', item_id });
    const finish = (id, delta) => {
        event({ type: 'response.created', response: { id } });
        event({ type: 'response.output_text.delta', response_id: id, delta });
        event({ type: 'response.done', response: { id, status: 'completed' } });
    };
    start('spoken');
    await until(() => session.questions.latest);
    assert.equal(session.questions.reserve().late, false);
    commit('spoken');
    commit('spoken');
    start('second');
    await until(() => session.questions.latest.id === 'second');
    assert.equal(sent.length, 0);
    session.questions.release('YWJj');
    await until(() => sent.length === 1);
    const request = sent[0];
    assert.equal(request.type, 'response.create');
    assert.equal(request.response.conversation, 'none');
    assert.deepEqual(request.response.input[0], { type: 'item_reference', id: 'spoken' });
    assert.equal(request.response.input[1].content[1].image_url, 'data:image/jpeg;base64,YWJj');
    commit('second');
    finish('r1', 'First');
    await until(() => sent.length === 2);
    assert.deepEqual(output.at(-1), { id: 'spoken', text: 'First', screen: true, done: true });
    assert.equal(sent[1].response.input, undefined);
    finish('r2', 'Second');
    await until(() => output.at(-1).text === 'Second' && output.at(-1).done);
    assert.equal(session.questions.reserve().late, true);
    session.questions.release('ZA==');
    await until(() => sent.length === 3);
    assert.equal(sent[2].response.input[0].id, 'second');
    finish('r3', 'Refined');
    await until(() => output.at(-1).text === 'Refined');
    assert.equal(output.at(-1).id, 'second');
    assert.equal(output.at(-1).screen, true);
    assert.deepEqual(errors, []);
    session.questions.reserve();
    session.questions.release('ZA==');
    await until(() => sent.length === 4);
    event({ type: 'error', error: { event_id: sent.at(-1).event_id, code: 'invalid_image' } });
    await until(() => errors.length === 1);
    commit('third');
    await until(() => sent.length === 5);
    assert.equal(sent.at(-1).response.input, undefined);
    finish('r5', 'Still listening');
    await until(() => output.at(-1).text === 'Still listening');
});

test('cancel, hide, expiry and stop cannot submit a stale screenshot', async () => {
    const calls = [];
    const q = new QuestionQueue((turn, image) => calls.push([turn.id, image]), assert.fail);
    assert.throws(() => q.reserve(), /Ask a question/);
    q.begin('a');
    q.reserve();
    assert.throws(() => q.reserve(), /Finish/);
    q.commit('a', 'test');
    q.discardScreens();
    await nextTurn();
    assert.deepEqual(calls, [['a', undefined]]);
    q.begin('b');
    q.reserve();
    q.release('do not send');
    q.discardScreens();
    q.commit('b');
    await nextTurn();
    assert.deepEqual(calls.at(-1), ['b', undefined]);
    q.latest.at -= 91000;
    assert.throws(() => q.reserve(), /Ask a question/);
    q.begin('c');
    q.reserve();
    q.commit('c');
    q.close();
    assert.equal(q.release('stale'), false);
    assert.equal(calls.length, 2);
});

test('switching a preview to a newer utterance releases only the original audio', async () => {
    const calls = [];
    const q = new QuestionQueue((turn, image) => calls.push([turn.id, image]), assert.fail);
    q.begin('first');
    q.reserve();
    q.commit('first');
    q.begin('second');
    q.commit('second');
    assert.equal(q.reserve('second').questionId, 'second');
    assert.deepEqual(calls, [['first', undefined]]);
    q.release('photo');
    await nextTurn();
    assert.deepEqual(calls, [['first', undefined], ['second', 'photo']]);
    q.close();
});

test('Whisper receives 16 kHz PCM and ends a phrase after 600 ms of silence', () => {
    const session = new WhisperSTTSession('whisper-tiny', {});
    const empty = Buffer.alloc(4800);
    const audio = Buffer.alloc(4800, 3);
    assert.equal(to16k(audio).length, 3200);
    assert.equal(to16k(audio).readInt16LE(0), audio.readInt16LE(0));
    assert.equal(speech(empty), false);
    let begun = 0, flushed = 0;
    session.on('speech', () => begun++);
    session.flush = () => { flushed++; };
    for (let i = 0; i < 10; i++) session.sendRealtimeInput(empty);
    assert.equal(begun, 0);
    for (let i = 0; i < 26; i++) session.sendRealtimeInput(audio.toString('base64'));
    assert.equal(begun, 1);
    for (let i = 0; i < 5; i++) session.sendRealtimeInput(empty);
    assert.equal(flushed, 0);
    session.sendRealtimeInput(empty);
    assert.equal(flushed, 1);
    return session.close();
});

test('Whisper groups speech across short pauses and long recordings until 1.2 seconds of silence', async () => {
    const session = new WhisperSTTSession('whisper-tiny', {}, { silenceDurationMs: 1200, joinLongTurns: true });
    const quiet = Buffer.alloc(4800);
    const voice = Buffer.alloc(4800, 3);
    const starts = [], results = [], chunks = ['What is the difference', 'between a join and a union?'];
    session.on('speech', id => starts.push(id));
    session.on('transcription', value => results.push(value));
    session.transcribe = async () => chunks.shift();
    session.sendRealtimeInput(voice);
    for (let i = 0; i < 11; i++) session.sendRealtimeInput(quiet);
    assert.equal(session.pending, 0);
    for (let i = 0; i < 236; i++) session.sendRealtimeInput(voice);
    for (let i = 0; i < 11; i++) session.sendRealtimeInput(quiet);
    await session.work;
    assert.equal(chunks.length, 1);
    assert.deepEqual(results, []);
    session.sendRealtimeInput(quiet);
    await session.work;
    assert.equal(starts.length, 1);
    assert.deepEqual(results, [{ id: starts[0], text: 'What is the difference between a join and a union?' }]);
    chunks.push('One full question?', 'Unexpected transcription of silence');
    for (let i = 0; i < 240; i++) session.sendRealtimeInput(voice);
    for (let i = 0; i < 12; i++) session.sendRealtimeInput(quiet);
    await session.work;
    assert.equal(starts.length, 2);
    assert.deepEqual(results[1], { id: starts[1], text: 'One full question?' });
    assert.equal(chunks.length, 1);
    await session.close();
});

test('on-device routing refuses remote LM Link models and external providers', async () => {
    const base = { type: 'llm', modelKey: 'example', vision: true };
    const models = localStudioModels([{ ...base, deviceIdentifier: 'remote' }, base,
        { ...base, deviceIdentifier: null }, { ...base, type: 'embedding', deviceIdentifier: null }]);
    assert.deepEqual(models, [{ name: 'LM Studio · example', vision: true, id: 'lmstudio:example' }]);
    await assert.rejects(answer({ model: 'openai:gpt-5' }, []).next(), /Select a local model/);
});
