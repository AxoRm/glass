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
