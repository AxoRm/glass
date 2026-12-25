const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { setImmediate: next } = require('node:timers/promises');
const { LiveGuide, parseStep, changed } = require('../src/features/listen/liveGuide');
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
    for (const box of [[1, 2, 0, 3], [0, 0, 1, 1], [0, 0, 1001, 1], [1, '1', 4, 4], [0, 0, 1000, 1000], [-1, 0, 2, 3], null]) {
        assert.equal(parseStep(JSON.stringify({ hint: 'Next', box })).box, null);
    }
    assert.throws(() => parseStep('{"hint":"broken'), /readable/);
    assert.equal(parseStep('Go\u202e to\nSettings').hint, 'Go  to Settings');
    assert.equal(parseStep('x'.repeat(500)).hint.length, 360);
    const target = parseStep('{"action":"highlight","hint":"Open files","box":[0.125,0.5,0.25,0.6],"text":"Files"}');
    assert.deepEqual(target.box, [125, 500, 250, 600]);
    assert.equal(target.text, '');
    assert.equal(parseStep('{"action":"explain","hint":"More detail","box":[0,0,50,50]}').box, null);
});

function fineText() {
    const empty = Buffer.alloc(480 * 270 * 4, 250);
    const detail = Buffer.from(empty);
    for (let y = 40; y < 52; y += 2) {
        for (let x = 138; x < 198; x += 3) {
            const i = (y * 480 + x) * 4;
            detail.fill(145, i, i + 3);
        }
    }
    return { empty, detail };
}

test('Fine text can change on an otherwise identical screen without triggering on a clock or a masked panel', () => {
    const sample = Buffer.alloc(160 * 90 * 4, 250);
    const { empty, detail } = fineText();
    assert.equal(changed(sample, sample, empty, detail), true);
    const clock = Buffer.from(empty);
    for (let y = 12; y < 24; y++) clock.fill(0, y * 480 * 4, (y * 480 + 14) * 4);
    assert.equal(changed(sample, sample, empty, clock), false);
    const { maskRegions } = require('../src/features/common/services/screenMask');
    const size = {width:480, height:270};
    maskRegions(detail, size, {x:0, y:0, ...size}, [{x:130, y:35, width:78, height:30}], true);
    assert.equal(changed(sample, sample, empty, detail), false);
    assert.equal(changed(sample, sample, detail, empty), false);
});

test('A selection followed immediately by navigation submits only the settled page and rejects a late response', async t => {
    const { empty, detail } = fineText();
    const sample = Buffer.alloc(160 * 90 * 4, 250);
    let frame = { displayId:'7', sample, detail:empty, base64:'initial' };
    const qa = fixture(t, { capture: async () => frame });
    const { guide } = qa;
    guide.start();
    await next();
    qa.time = 4200;
    frame = { ...frame, sample:Buffer.alloc(sample.length, 120), base64:'selection' };
    await guide.tick();
    assert.equal(qa.hidden, true);
    assert.equal(guide.state, 'waiting');
    assert.equal(qa.requests.length, 1);
    qa.time += 220;
    frame = { ...frame, sample, detail, base64:'next' };
    const ask = guide.ask;
    guide.ask = async request => {
        frame = { ...frame, detail:empty, base64:'later' };
        return ask(request);
    };
    await guide.tick();
    assert.equal(guide.state, 'waiting');
    assert.equal(qa.draws.length, 1);
    assert.equal(guide.previous, null);
    qa.time += 2000;
    guide.ask = ask;
    await guide.tick();
    assert.deepEqual(qa.requests.map(request => request.image), ['initial', 'next', 'later']);
    assert.equal(guide.state, 'ready');
    assert.equal(qa.draws.length, 2);
});

test('Guide detects text updates in a fixed layout while ignoring a pointer or a ticking clock', () => {
    const before = Buffer.alloc(160 * 90 * 4, 250);
    const after = Buffer.from(before);
    after.fill(30, 200, 200 + 4 * 8);
    assert.equal(changed(before, after), false);
    for (let row = 10; row < 13; row++) {
        for (let x = 25; x < 82; x += 3) {
            const i = (row * 160 + x) * 4;
            after.fill(229, i, i + 3);
        }
    }
    assert.equal(changed(before, after), true);
});

test('Local screen comparison ignores the moving Glass panels on a left-hand display', () => {
    const original = Buffer.alloc(160 * 90 * 4);
    const updated = Buffer.from(original);
    updated.fill(255, 0, 160 * 4 * 10);
    assert.equal(changed(original, updated), true);
    const { maskRegions } = require('../src/features/common/services/screenMask');
    maskRegions(updated, {width:160, height:90}, { x: -1600, y: -60, width: 1600, height: 900 }, [
        { x: -1600, y: -60, width: 1600, height: 100 },
        { x: 200, y: 200, width: 500, height: 400 },
    ], true);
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
    qa.time = 1999;
    await guide.tick();
    assert.equal(qa.hidden, true);
    assert.equal(qa.states.at(-1).state, 'waiting');
    qa.time = 2000;
    await guide.tick();
    assert.equal(qa.requests.length, 2);
    assert.equal(JSON.parse(qa.requests[1].context).task, 'Sum values');
    await guide.toggleHighlight();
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

test('Switching highlights restores the current visual without sending another request or reviving an old step', async t => {
    const qa = fixture(t);
    const { guide } = qa;
    guide.start();
    await next();
    const first = qa.draws[0];
    await guide.toggleHighlight();
    assert.equal(qa.hidden, true);
    assert.equal(qa.states.at(-1).highlightEnabled, false);
    await guide.toggleHighlight();
    assert.deepEqual(qa.draws[1], first);
    assert.equal(qa.requests.length, 1);
    await guide.toggleHighlight();
    qa.time = 2000;
    qa.color = 125;
    guide.ask = async input => {
        qa.requests.push(input);
        return JSON.stringify({ hint: 'Use the menu.', box: [710, 20, 740, 50] });
    };
    await guide.tick();
    assert.equal(qa.requests.length, 2);
    assert.equal(qa.draws.length, 2);
    assert.equal(qa.states.at(-1).highlightEnabled, false);
    await guide.toggleHighlight();
    assert.equal(qa.draws[2].step.hint, 'Use the menu.');
    assert.equal(qa.states.at(-1).highlightEnabled, true);
    assert.equal(qa.requests.length, 2);
    guide.pause();
    await guide.toggleHighlight();
    await guide.toggleHighlight();
    assert.equal(qa.draws.length, 3);
    assert.equal(qa.hidden, true);
    guide.close();
    await guide.toggleHighlight();
    assert.equal(qa.draws.length, 3);
});

test('Turning off highlights while a step is in flight also hides its result until explicitly restored', async t => {
    let finish;
    const qa = fixture(t, { ask: () => new Promise(resolve => { finish = resolve; }) });
    qa.guide.start();
    await next();
    await qa.guide.toggleHighlight();
    finish(result);
    await next();
    assert.equal(qa.draws.length, 0);
    assert.equal(qa.states.at(-1).state, 'ready');
    await qa.guide.toggleHighlight();
    assert.equal(qa.draws[0].step.text, 'return sum(values)');
    qa.color = 220;
    qa.time = 800;
    await qa.guide.tick();
    await qa.guide.toggleHighlight();
    await qa.guide.toggleHighlight();
    assert.equal(qa.states.at(-1).state, 'waiting');
    assert.equal(qa.hidden, true);
    assert.equal(qa.draws.length, 1);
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

test('A changing page cannot turn a previous model suggestion into a new user goal', async t => {
    const qa = fixture(t, { goal:'' });
    qa.guide.start();
    await next();
    qa.time = 5500;
    qa.color = 125;
    await qa.guide.tick();
    const context = JSON.parse(qa.requests[1].context);
    assert.equal(context.goal, '');
    assert.equal(context.task, '');
    assert.equal(qa.states.at(-1).state, 'ready');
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

test('Guide retains a hint on a manual recheck but discards a late answer for a different screen', async t => {
    const qa = fixture(t);
    const { guide } = qa;
    guide.start();
    await next();
    const first = qa.states.at(-1).step;
    let finish;
    guide.ask = () => new Promise(resolve => { finish = resolve; });
    guide.check();
    await next();
    assert.equal(qa.states.at(-1).state, 'reading');
    assert.deepEqual(qa.states.at(-1).previous, { hint: first.hint, text: first.text });
    qa.color = 220;
    finish(JSON.stringify({ hint: 'Open the totals.', task: 'Obsolete task', box: [1, 2, 4, 5] }));
    await next();
    assert.equal(qa.states.at(-1).state, 'waiting');
    assert.equal(qa.states.at(-1).step, null);
    assert.equal(qa.states.at(-1).previous, null);
    assert.equal(guide.task, 'Sum values');
    assert.equal(qa.draws.length, 1);
    guide.pause();
    assert.equal(qa.states.at(-1).previous, null);
});

test('Guide clears the previous hint while waiting and sends only the newest screen after the cooldown', async t => {
    const qa = fixture(t);
    const { guide } = qa;
    guide.capture = async () => ({ displayId: qa.id, base64: String(qa.color), sample: Buffer.alloc(40, qa.color) });
    guide.start();
    await next();
    qa.color = 125;
    qa.time = 1250;
    await guide.tick();
    assert.equal(qa.states.at(-1).state, 'waiting');
    assert.equal(qa.states.at(-1).previous, null);
    assert.equal(qa.states.at(-1).step, null);
    assert.equal(qa.hidden, true);
    qa.color = 220;
    qa.time = 2000;
    await guide.tick();
    assert.deepEqual(qa.requests.map(request => request.image), ['0', '220']);
    assert.equal(qa.states.at(-1).state, 'ready');
});

test('An unreadable reply for a screen that has already changed cannot pause the guide', async t => {
    let finish;
    const qa = fixture(t, { ask: () => new Promise(resolve => { finish = resolve; }) });
    const { guide } = qa;
    guide.start();
    await next();
    qa.color = 125;
    finish('{unfinished');
    await next();
    assert.equal(guide.paused, false);
    assert.equal(qa.states.at(-1).state, 'waiting');
    assert.equal(qa.states.at(-1).previous, null);
    assert.equal(qa.draws.length, 0);
});

test('A spoken follow-up during a slow response queues the new words without starving the first step', async t => {
    let finish;
    const qa = fixture(t);
    const { guide } = qa;
    const ask = guide.ask;
    guide.ask = () => new Promise(resolve => { finish = resolve; });
    guide.start();
    await next();
    guide.commit('second', 'And where do I click?');
    guide.ask = ask;
    finish(result);
    await next();
    assert.equal(qa.states.at(-1).previous.hint, 'Write the formula.');
    assert.equal(qa.draws.length, 0);
    qa.time = 5500;
    await guide.tick();
    assert.deepEqual(qa.requests[0].turns, ['second']);
    assert.equal(JSON.parse(qa.requests[0].context).task, 'Sum values');
    assert.equal(qa.states.at(-1).state, 'ready');
});

test('Guide can read a fenced step after a preface and still rejects broken JSON', () => {
    const fence = '\x60'.repeat(3);
    assert.deepEqual(parseStep('Next step:\n' + fence + 'json\n' + result + '\n' + fence), parseStep(result));
    assert.equal(parseStep('{"step":"Open the folder."}').hint, 'Open the folder.');
    assert.throws(() => parseStep('{"hint":"not complete'), /readable/);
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
    assert.deepEqual(frame.response.tool_choice, { type: 'function', name: 'show_step' });
    assert.equal(frame.response.tools.length, 1);
    assert.equal(frame.response.tools[0].name, 'show_step');
    assert.ok(frame.response.tools[0].parameters.required.includes('box'));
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
    const ask = () => session.guideStep({ image: 'c', context: 'highlight', turns: [] });
    const structured = ask();
    socket.message({ type: 'response.created', response: { id: 'tool' } });
    socket.message({ type: 'response.output_text.delta', response_id: 'tool', delta: 'I can show you.' });
    socket.message({ type: 'response.function_call_arguments.done', response_id: 'tool', name: 'show_step', arguments: result });
    socket.message({ type: 'response.done', response: { id: 'tool', status: 'completed' } });
    assert.equal(await structured, result);
    const final = ask();
    socket.message({ type: 'response.created', response: { id: 'final' } });
    socket.message({ type: 'response.done', response: { id: 'final', status: 'completed', output: [
        { type: 'function_call', name: 'ignore_this', arguments: 'wrong' },
        { type: 'function_call', name: 'show_step', arguments: result },
    ] } });
    assert.deepEqual(parseStep(await final).box, [35, 40, 260, 100]);
    const wrong = ask();
    socket.message({ type: 'response.created', response: { id: 'other' } });
    socket.message({ type: 'response.function_call_arguments.done', response_id: 'final', name: 'show_step', arguments: result });
    socket.message({ type: 'response.output_item.done', response_id: 'other', item: { type: 'function_call', name: 'unknown', arguments: result } });
    socket.message({ type: 'response.done', response: { id: 'other', status: 'completed' } });
    assert.equal(await wrong, '');
    const third = session.guideStep({ image: 'b', context: 'next', turns: [] });
    socket.message({ type: 'error', error: { event_id: socket.frames.at(-1).event_id } });
    await assert.rejects(third, /could not answer/);
});
