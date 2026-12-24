const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { setImmediate: next } = require('node:timers/promises');
const { LiveGuide, parseStep, changed, ignorePanels } = require('../src/features/listen/liveGuide');
const { RealtimeSession } = require('../src/features/listen/realtimeSession');

const result = JSON.stringify({ hint: 'Write the formula.', box: [35, 40, 260, 100], text: 'return sum(values)', task: 'Sum values' });

function fixture(t, options = {}) {
    const qa = { requests: [], draws: [], states: [], color: 0, time: 0, id: '7' };
    const guide = new LiveGuide({
        goal: 'Help me', language: 'en', display: { id: '7', name: 'External' },
        now: () => qa.time,
        capture: async () => ({ displayId: qa.id, base64: 'abcd', sample: Buffer.alloc(40, qa.color) }),
        ask: async input => {
            qa.requests.push(input);
            return result;
        },
        overlay: {
            clear() { qa.hidden = true; },
            draw(id, step) { qa.hidden = false; qa.draws.push({ id, step }); },
            close() { qa.closed = true; },
        },
        show: status => qa.states.push(status),
        ...options,
    });
    t.after(() => guide.close());
    qa.guide = guide;
    return qa;
}

test('Guide accepts only bounded rectangles, clears control characters and rejects broken responses', () => {
    const fence = '\x60'.repeat(3);
    const step = parseStep(fence + 'json\n' + result + '\n' + fence);
    assert.deepEqual(step.box, [35, 40, 260, 100]);
    assert.equal(step.text, 'return sum(values)');
    for (const box of [[1, 2, 0, 3], [0, 0, 1001, 1], [1, '1', 4, 4], [0, 0, 1000, 1000], [-1, 0, 2, 3], null]) {
        assert.equal(parseStep(JSON.stringify({ hint: 'Next', box })).box, null);
    }
    assert.throws(() => parseStep('{"hint":"broken'), /readable/);
    assert.equal(parseStep('Go\u202e to\nSettings').hint, 'Go  to Settings');
    assert.equal(parseStep('x'.repeat(500)).hint.length, 360);
});

test('Local screen comparison ignores the moving Glass panels on a left-hand display', () => {
    const original = Buffer.alloc(160 * 90 * 4);
    const updated = Buffer.from(original);
    updated.fill(255, 0, 160 * 4 * 10);
    assert.equal(changed(original, updated), true);
    ignorePanels(updated, { x: -1600, y: -60, width: 1600, height: 900 }, [
        { x: -1600, y: -60, width: 1600, height: 100 },
        { x: 200, y: 200, width: 500, height: 400 },
    ]);
    assert.equal(changed(original, updated), false);
    assert.equal(changed(updated, original), false);
    updated.fill(220, 160 * 4 * 60, 160 * 4 * 65);
    assert.equal(changed(original, updated), true);
});

test('Guide chooses inline text contrast at the suggested line without capturing another frame', async t => {
    const sample = Buffer.alloc(160 * 90 * 4);
    let captures = 0;
    const qa = fixture(t, {
        capture: async () => {
            captures++;
            return { displayId: '7', base64: 'abcd', sample: Buffer.from(sample) };
        },
        ask: async () => JSON.stringify({ hint: 'Complete the sentence.', box: [500, 300, 840, 340], text: 'next', font: 'sans' }),
    });
    const { guide } = qa;
    guide.start();
    await next();
    assert.equal(qa.draws[0].step.darkText, false);
    assert.equal(qa.draws[0].step.font, 'sans');
    sample.fill(255, (28 * 160 + 80) * 4, (28 * 160 + 92) * 4);
    guide.check();
    await next();
    assert.equal(qa.draws[1].step.darkText, true);
    assert.equal(captures, 4);
    assert.equal(qa.states.at(-1).step.text, 'next');
    assert.equal(parseStep(result).font, 'mono');
    assert.equal(parseStep('{"hint":"Test","font":"untrusted"}').font, 'mono');
});

test('The guide pins the display, remembers the task and debounces automatic but not explicit checks', async t => {
    const qa = fixture(t);
    const { guide } = qa;
    await guide.tick();
    assert.equal(qa.requests.length, 0);
    guide.start();
    await next();
    assert.equal(qa.draws[0].id, '7');
    assert.equal(qa.states.at(-1).state, 'ready');
    await guide.tick();
    assert.equal(qa.requests.length, 1);
    qa.color = 125;
    qa.time = 4500;
    await guide.tick();
    assert.equal(qa.hidden, true);
    assert.equal(qa.states.at(-1).state, 'waiting');
    qa.time = 5000;
    await guide.tick();
    assert.equal(qa.requests.length, 2);
    assert.equal(JSON.parse(qa.requests[1].context).task, 'Sum values');
    guide.dismiss();
    assert.equal(qa.hidden, true);
    guide.check();
    await next();
    assert.equal(qa.requests.length, 3);
    qa.id = '9';
    await guide.tick();
    assert.equal(qa.states.at(-1).state, 'paused');
    assert.equal(qa.requests.length, 3);
    assert.equal(qa.hidden, true);
});

test('Guide waits for a complete spoken task, keeps it for one step and never displays stale frames', async t => {
    const qa = fixture(t);
    const { guide } = qa;
    guide.start();
    await next();
    qa.time = 6000;
    guide.speech();
    qa.color = 200;
    await guide.tick();
    assert.equal(qa.requests.length, 1);
    guide.commit('turn1', 'Find the sum');
    await next();
    assert.deepEqual(qa.requests[1].turns, ['turn1']);
    assert.deepEqual(JSON.parse(qa.requests[1].context).speech, ['Find the sum']);
    qa.time += 5500;
    guide.ask = async request => {
        assert.deepEqual(request.turns, []);
        qa.color = 195;
        return result;
    };
    qa.color = 40;
    await guide.tick();
    assert.equal(qa.states.at(-1).state, 'waiting');
    assert.equal(qa.states.at(-1).step, null);
    assert.equal(qa.hidden, true);
    assert.equal(qa.draws.length, 2);
});

test('Pausing or closing discards a late response and resume captures a new frame', async t => {
    let finish;
    const qa = fixture(t, { ask: () => new Promise(resolve => { finish = resolve; }) });
    const { guide } = qa;
    guide.start();
    await next();
    guide.pause();
    guide.commit('paused', 'Do not forward');
    guide.start();
    assert.equal(qa.states.at(-1).state, 'reading');
    finish(result);
    await next();
    assert.equal(qa.draws.length, 0);
    assert.equal(guide.count, 2);
    assert.deepEqual(guide.turns, []);
    guide.close();
    finish(result);
    await next();
    assert.equal(qa.closed, true);
    assert.equal(qa.draws.length, 0);
    assert.equal(guide.task, '');
});

test('An unreadable result pauses automatic submissions until the user resumes', async t => {
    const qa = fixture(t, { ask: async () => '{bad' });
    qa.guide.start();
    await next();
    assert.equal(qa.states.at(-1).state, 'paused');
    assert.match(qa.states.at(-1).message, /readable/);
    qa.time += 7000;
    qa.guide.check();
    await qa.guide.tick();
    assert.equal(qa.guide.count, 1);
});

test('Realtime sends one isolated screenshot with speech references and keeps raw output out of the conversation', async t => {
    let socket;
    class Socket extends EventEmitter {
        static OPEN = 1;
        constructor() { super(); socket = this; this.readyState = 1; this.frames = []; }
        send(data) { this.frames.push(JSON.parse(data)); }
        message(data) { this.emit('message', JSON.stringify(data)); }
        close() { this.readyState = 3; }
    }
    const turns = [];
    const session = new RealtimeSession(assert.fail, assert.fail);
    t.after(() => session.close());
    const start = session.start({ model: 'gpt-realtime', guide: { commit: id => turns.push(id), speech() {} } }, Socket);
    socket.emit('open');
    socket.message({ type: 'session.updated' });
    await start;
    assert.equal(socket.frames[0].session.audio.input.turn_detection.create_response, false);
    socket.message({ type: 'input_audio_buffer.speech_started', item_id: 'a' });
    socket.message({ type: 'input_audio_buffer.committed', item_id: 'a' });
    const request = session.guideStep({ image: 'abcd', context: 'goal', turns });
    const frame = socket.frames.at(-1);
    assert.equal(frame.type, 'response.create');
    assert.equal(frame.response.conversation, 'none');
    assert.deepEqual(frame.response.input[0], { type: 'item_reference', id: 'a' });
    assert.equal(frame.response.input[1].content[1].image_url, 'data:image/jpeg;base64,abcd');
    socket.message({ type: 'response.created', response: { id: 'r' } });
    socket.message({ type: 'response.output_text.delta', response_id: 'r', delta: result });
    socket.message({ type: 'response.done', response: { id: 'r', status: 'completed' } });
    assert.equal(await request, result);
    const second = session.guideStep({ image: 'b', context: 'next', turns: [] });
    assert.equal(socket.frames.at(-1).response.input.length, 1);
    socket.message({ type: 'response.created', response: { id: 'z' } });
    socket.message({ type: 'response.done', response: { id: 'z', status: 'completed', output: [{ content: [{ text: result }] }] } });
    assert.equal(await second, result);
    const third = session.guideStep({ image: 'b', context: 'next', turns: [] });
    socket.message({ type: 'error', error: { event_id: socket.frames.at(-1).event_id } });
    await assert.rejects(third, /could not answer/);
});
