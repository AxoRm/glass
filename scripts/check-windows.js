const { launch, panel } = require('./check-package');
const { chromium } = require('playwright-core');
const { WebSocketServer } = require('ws');
const fs = require('fs');
const assert = require('node:assert/strict');
const path = require('path');
const out = path.resolve('output/playwright');
fs.mkdirSync(out, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
let step = '';
const log = (...args) => {
    step = args.join(' ');
    console.log(step);
};
const combo = (page, name) => page.getByRole('combobox', { name, exact: true });
const selected = field => field.evaluate(el => el.getRootNode().host.value);
async function choose(field, value) {
    await field.click();
    const index = await field.evaluate((el, target) =>
        el.getRootNode().host.options.findIndex(item => typeof target === 'string' ? item.id === target : item.name === target.label), value);
    assert.ok(index >= 0, 'Option missing: ' + JSON.stringify(value));
    await field.page().getByRole('option').nth(index).click();
}
async function run() {
    assert.equal(process.platform, 'win32');
    const { app, errors, output, profile } = await launch(!process.argv.includes('--package'));
    let browser, web, header, listen, settings, ask, editor;
    const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    await new Promise(resolve => server.once('listening', resolve));
    let config, socket;
    let rejectFilter = false;
    const frames = [];
    let count = 0;
    const send = msg => socket.send(JSON.stringify(msg));
    server.on('connection', ws => {
        socket = ws;
        ws.on('message', raw => {
            const msg = JSON.parse(raw.toString());
            if (msg.type === 'session.update') {
                if (msg.event_id && rejectFilter) {
                    rejectFilter = false;
                    ws.send(JSON.stringify({ type: 'error', error: { event_id: msg.event_id } }));
                    return;
                }
                config = msg.session;
                setTimeout(() => ws.send(JSON.stringify({ type: 'session.updated', session: config })), 120);
            }
            if (msg.type === 'input_audio_buffer.append') {
                frames.push(Buffer.from(msg.audio, 'base64'));
                count++;
            }
        });
    });
    const shot = async (p, n) => p.screenshot({ path: path.join(out, n + '.png'), timeout: 5000 });
    const button = (p, name) => p.getByRole('button', { name, exact: true });
    const vis = () =>
        app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().map(w => [
                w.webContents.getURL().split('/').at(-1),
                w.isVisible(),
                w.getBounds().width,
                w.getBounds().height,
            ])
        );
    try {
        header = await app.firstWindow({ timeout: 30000 });
        await button(header, 'Connect a model').waitFor();
        await shot(header, 'welcome');
        const url = await app.evaluate(() => process.env.pickleglass_WEB_URL);
        log('startup', JSON.stringify(await vis()));
        if (!process.argv.includes('--noweb')) {
            browser = await chromium.launch();
            web = await browser.newPage({ viewport: { width: 1366, height: 840 } });
            web.setDefaultTimeout(6000);
            web.on('pageerror', e => errors.push(e.message));
            await web.goto(url + '/personalize');
            await button(web, 'Use a copy').waitFor();
            await shot(web, 'library');
            await button(web, 'Use a copy').click();
            await web.getByLabel('Name', { exact: true }).fill('My audio prompt');
            await web.locator('textarea').fill('Do not stop mid-answer. Continue when I speak.');
            await button(web, 'Save').click();
            await web.getByText('Saved', { exact: true }).waitFor();
            await web.reload();
            await web.getByText('My audio prompt', { exact: true }).click();
            await web.locator('textarea').fill('Continue speaking text over interruptions. QA');
            await button(web, 'Save').click();
            await web.getByText('Saved', { exact: true }).waitFor();
            await web.getByLabel('Search instructions', { exact: true }).fill('interruptions');
            const result = button(web, 'My audio prompt');
            await result.waitFor();
            assert.equal(await result.count(), 1);
            await button(web, 'Clear search').click();
            await web.setViewportSize({ width: 380, height: 780 });
            await shot(web, 'mobile');
            assert.equal(await web.evaluate(() => document.documentElement.scrollWidth), 380);
            await web.setViewportSize({ width: 1366, height: 840 });
            log('web OK');
        }
        await app.evaluate(({ app, globalShortcut }, url) => {
            const req = (
                typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json')
            )('node:module').createRequire(app.getAppPath() + '/package.json');
            global.qaReq = req;
            const Socket = req('ws');
            req.cache[req.resolve('ws')].exports = class extends Socket {
                constructor() {
                    super(url);
                }
            };
            const fetch = req('node-fetch');
            req.cache[req.resolve('node-fetch')].exports = async (u, ...args) =>
                String(u).includes('api.openai.com/v1/models')
                    ? {
                          ok: true,
                          json: async () => ({
                              data: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-5.4', 'gpt-5', 'gpt-6.3-astra', 'gpt-realtime', 'gpt-realtime-mini',
                                  'gpt-realtime-2', 'gpt-realtime-2.1', 'gpt-4o-transcribe', 'gpt-9.2'].map(id => ({
                                  id,
                              })),
                          }),
                      }
                    : fetch(u, ...args);
            const register = globalShortcut.register.bind(globalShortcut);
            const listen = req('./src/features/listen/listenService');
            const receive = listen.receive.bind(listen);
            global.qaFrames = { mic: [], system: [] };
            listen.receive = (channel, packet) => {
                const frames = global.qaFrames[channel];
                frames.push(packet.data);
                if (frames.length > 40) frames.shift();
                return receive(channel, packet);
            };
            global.qaCallbacks = {};
            globalShortcut.register = (key, cb) => {
                global.qaCallbacks[key] = cb;
                return register(key, cb);
            };
        }, 'ws://127.0.0.1:' + server.address().port);
        await button(header, 'Connect a model').click();
        await header.getByLabel('API key').waitFor();
        await shot(header, 'provider');
        await header.getByLabel('API key').fill('sk-test-synthetic');
        await button(header, 'Connect').click();
        await button(header, 'Listen').waitFor();
        await wait(800);
        log('connected', JSON.stringify(await vis()));
        assert.equal(
            await app.evaluate(() =>
                global
                    .qaReq('./src/features/common/repositories/providerSettings/sqlite.repository')
                    .getRawApiKeys()
                    .some(row => row.api_key?.startsWith('os-key:'))
            ),
            true
        );
        await shot(header, 'toolbar');
        await button(header, 'Settings').click();
        settings = await panel(app, 'settings');
        await button(settings, 'Refresh models').waitFor();
        await shot(settings, 'models');
        await button(settings, 'Refresh models').click();
        await settings.getByText('Model list updated.').waitFor();
        const answerModel = combo(settings, 'Answers and summaries');
        const answerEffort = combo(settings, 'Reasoning effort');
        const selectModel = async id => {
            await choose(answerModel, id);
            await settings.getByText('Model saved.').waitFor();
            await settings.waitForFunction(id => window.api.settingsView.getSelectedModels().then(m => m.llm === id), id);
        };
        await selectModel('gpt-4.1-mini');
        assert.ok(await answerEffort.isDisabled());
        await shot(settings, 'reasoning-unavailable');
        for (const [model, levels] of [
            ['gpt-5', ['minimal', 'low', 'medium', 'high']],
            ['gpt-6.3-astra', ['low', 'medium', 'high', 'xhigh', 'max']],
            ['gpt-5.4', ['none', 'low', 'high', 'xhigh', 'medium']],
        ]) {
            await selectModel(model);
            for (const value of levels) {
                await choose(answerEffort, value);
                await settings.waitForFunction(value => window.api.settingsView.getReasoningEffort().then(v => v === value), value);
                await settings.getByText('Reasoning level saved.').waitFor();
                assert.equal(await selected(answerEffort), value);
                if (model === 'gpt-5.4' || value === 'max' || value === 'minimal') await shot(settings, 'effort-' + value);
            }
        }
        log('text reasoning levels OK');
        await button(settings, 'Providers').click();
        await settings.locator('summary').first().click();
        await shot(settings, 'providers');
        await button(settings, 'Controls').click();
        await settings.getByText('Ctrl+Alt+N', { exact: true }).waitFor();
        await shot(settings, 'controls');
        await button(settings, 'Edit shortcuts').click();
        editor = await panel(app, 'shortcut-settings');
        await button(editor, 'Save').waitFor();
        await shot(editor, 'editor');
        await button(editor, 'Edit Mute or unmute mic').click();
        await editor.keyboard.press('Control+Alt+B');
        assert.equal(await editor.getByLabel('Mute or unmute mic', { exact: true }).inputValue(), 'Ctrl+Alt+B');
        await button(editor, 'Save').click();
        await wait(350);
        assert.equal(await settings.evaluate(async () => (await window.api.settingsView.getCurrentShortcuts()).toggleMicrophone), 'Ctrl+Alt+B');
        await wait(300);
        if ((await vis()).some(([url, v]) => url.endsWith('view=settings') && v)) await button(settings, 'Close settings').click();
        log('settings OK');
        await button(header, 'Listen').click();
        listen = await panel(app, 'listen');
        await button(listen, 'Realtime').waitFor();
        log(JSON.stringify(await vis()));
        await shot(listen, 'listen');
        await button(listen, 'Realtime').click();
        const realtimeModel = listen.getByRole('combobox', { name: 'Model', exact: true });
        const realtimeEffort = combo(listen, 'Reasoning effort');
        const filter = combo(listen, 'Noise filter');
        for (const id of ['gpt-realtime', 'gpt-realtime-mini', 'gpt-realtime-2', 'gpt-realtime-2.1']) {
            await choose(realtimeModel, id);
            assert.equal(await realtimeEffort.isEnabled(), id.startsWith('gpt-realtime-2'));
        }
        for (const effort of ['minimal', 'low', 'medium', 'xhigh', 'high']) {
            await choose(realtimeEffort, effort);
            assert.equal(await selected(realtimeEffort), effort);
            await shot(listen, 'rt-' + effort);
        }
        for (const value of ['off', 'near_field', 'far_field']) {
            await choose(filter, value);
            await shot(listen, 'filter-' + value);
        }
        for (const id of ['mic', 'system', 'both']) {
            await choose(combo(listen, 'Audio source'), id);
            await shot(listen, 'source-' + id);
        }
        await button(listen, 'Transcript').click();
        assert.equal(await filter.count(), 0);
        await button(listen, 'Realtime').click();
        assert.equal(await selected(realtimeModel), 'gpt-realtime-2.1');
        assert.equal(await selected(realtimeEffort), 'high');
        assert.equal(await selected(filter), 'far_field');
        log('Realtime reasoning and noise controls OK');
        if (web) {
            await web.locator('textarea').fill('Continue speaking text over interruptions. QA');
            await web.getByLabel('Name', { exact: true }).fill('My audio prompt 2');
            await button(web, 'Save').click();
            await button(web, 'My audio prompt 2').waitFor();
            await listen.waitForFunction(() => document.querySelector('pickle-glass-app')?.shadowRoot
                .querySelector('listen-view')?.options?.presets.some(item => item.title === 'My audio prompt 2'));
        }
        await choose(combo(listen, 'Instruction'), web ? { label: 'My audio prompt 2' } : 'live-answers');
        const mockInputs = () => listen.evaluate(() => {
            const context = (window.context = new AudioContext());
            window.qaTracks = [];
            const create = freq => {
                const osc = context.createOscillator(),
                    gain = context.createGain(),
                    dst = context.createMediaStreamDestination();
                osc.frequency.value = freq;
                gain.gain.value = 0.18;
                osc.connect(gain);
                gain.connect(dst);
                osc.start();
                context.resume();
                window.qaTracks.push(dst.stream.getAudioTracks()[0]);
                return dst.stream;
            };
            navigator.mediaDevices.getUserMedia = async () => create(330);
            navigator.mediaDevices.getDisplayMedia = async () => create(660);
        });
        await mockInputs();
        await button(listen, 'Start Realtime').click();
        await listen.getByText(/^● /).waitFor();
        await wait(950);
        assert.equal(config.audio.input.turn_detection.interrupt_response, false);
        assert.deepEqual(config.reasoning, { effort: 'high' });
        assert.deepEqual(config.audio.input.noise_reduction, { type: 'far_field' });
        assert.equal(config.audio.input.turn_detection.type, web ? 'server_vad' : 'semantic_vad');
        assert.match(config.instructions, web ? /over interruptions. QA/ : /допиши/);
        assert.ok(frames.length > 4, frames.length + ' frames');
        log('audio started', count);
        const power = (buf, f) => {
            let x = 0,
                y = 0;
            for (let i = 0; i < 2400; i++) {
                const a = (i * 2 * Math.PI * f) / 24000;
                const z = buf.readInt16LE(2 * i);
                x += z * Math.cos(a);
                y += z * Math.sin(a);
            }
            return Math.round(Math.hypot(x, y) / 1200);
        };
        const level = () => [330, 660].map(f => Math.max(...frames.slice(-5).map(b => power(b, f))));
        log('mic and system levels', level());
        assert.ok(level().every(n => n > 500));
        send({ type: 'response.created', response: { id: 'r1' } });
        send({ type: 'response.output_text.delta', response_id: 'r1', delta: (web ? '' : '[ANSWER] ') + 'Кэш хранит копию данных рядом с приложением.' });
        await listen.getByText('Кэш хранит копию данных рядом с приложением.').waitFor();
        rejectFilter = true;
        await choose(filter, 'off');
        await listen.getByText('Filter change not confirmed. Try again.').waitFor();
        assert.equal(await selected(filter), 'far_field');
        await shot(listen, 'filter-error');
        await choose(filter, 'off');
        await listen.getByText('Applying…').waitFor();
        await filter.waitFor();
        assert.equal(config.audio.input.noise_reduction, null);
        assert.equal(await selected(filter), 'off');
        await choose(filter, 'near_field');
        await filter.waitFor();
        assert.deepEqual(config.audio.input.noise_reduction, { type: 'near_field' });
        await listen.getByText('Кэш хранит копию данных рядом с приложением.').waitFor();
        log('live filter rejection, retry and change OK');
        send({ type: 'input_audio_buffer.speech_started' });
        const toggle = async (shortcut = 'Ctrl+Alt+B') =>
            app.evaluate(({ globalShortcut }, key) => {
                const ok = globalShortcut.isRegistered(key);
                global.qaCallbacks[key]?.();
                return { ok, keys: Object.keys(global.qaCallbacks) };
            }, shortcut);
        const verifySolo = async channel => {
            const start = frames.length;
            await wait(1150);
            const raw = await app.evaluate((_, channel) => global.qaFrames[channel], channel);
            const packets = frames.slice(start + 2).filter(buf => buf.some(sample => sample !== 0));
            assert.ok(packets.length >= 4, 'Expected single-source audio packets');
            assert.ok(packets.every(buf => raw.includes(buf.toString('base64'))), 'Unexpected audio mixed into ' + channel);
            assert.ok(level()[channel === 'mic' ? 0 : 1] > 500);
            log('single source', channel, packets.length, 'byte-identical packets', level());
        };
        const r = await toggle();
        log('hotkey', JSON.stringify(r));
        assert.ok(r.ok);
        await listen.getByText(/Microphone muted/).waitFor();
        await verifySolo('system');
        const muteSystem = button(listen, 'Mute system audio');
        await muteSystem.click({ position: { x: 5, y: 12 } });
        await listen.getByText('Microphone muted · System audio muted').waitFor();
        await shot(listen, 'both-muted');
        assert.deepEqual(await listen.evaluate(() => window.qaTracks.map(t => t.enabled)), [false, false]);
        const mutedAt = frames.length;
        await wait(1100);
        send({ type: 'input_audio_buffer.speech_stopped' });
        await wait(200);
        assert.ok(frames.slice(mutedAt).every(frame => frame.every(byte => byte === 0)));
        const endOfTurn = frames.length;
        await wait(300);
        assert.equal(frames.length, endOfTurn);
        await button(listen, 'Unmute mic').focus();
        await listen.keyboard.press('Space');
        await listen.getByText('Microphone on · System audio muted').waitFor();
        await verifySolo('mic');
        assert.deepEqual(await listen.evaluate(() => window.qaTracks.map(t => t.enabled)), [true, false]);
        send({
            type: 'response.output_text.delta',
            response_id: 'r1',
            delta: ' Например, повторный запрос можно выполнить без обращения к серверу.',
        });
        send({ type: 'response.done', response: { id: 'r1', status: 'completed' } });
        await listen.getByText(/обращения к серверу/).waitFor();
        await shot(listen, 'answer');
        await header.evaluate(() => window.api.settingsView.setResourceMode('memory'));
        const hiddenAt = count;
        await header.locator('.hide').click();
        await wait(3650);
        assert.ok((await vis()).every(([, v]) => !v));
        assert.ok(!listen.isClosed() && count > hiddenAt + 5);
        assert.ok(settings.isClosed() && editor.isClosed());
        assert.ok((await toggle('Ctrl+Alt+N')).ok);
        await wait(800);
        assert.ok(level().every(n => n > 500));
        await app.evaluate(() => global.qaReq('./src/features/shortcuts/shortcutsService').toggleAllWindowsVisibility(true));
        await wait(350);
        await listen.getByText(/обращения к серверу/).waitFor();
        await header.evaluate(() => window.api.settingsView.setResourceMode('balanced'));
        await button(listen, 'Stop').click();
        await listen.getByText('Stopped').waitFor();
        await wait(250);
        assert.ok(await listen.evaluate(() => window.qaTracks.length === 2 && window.qaTracks.every(t => t.readyState === 'ended')));
        assert.equal(await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Ctrl+Alt+B')), false);
        assert.equal(await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Ctrl+Alt+N')), false);
        await button(listen, 'Done').click();
        log('audio stop OK', count);

        await app.evaluate(({ desktopCapturer, nativeImage, BrowserWindow, app }) => {
            global.qaShows = [];
            global.qaShots = 0;
            global.qaCalls = 0;
            desktopCapturer.getSources = async () => {
                global.qaShots++;
                return [{ thumbnail: nativeImage.createFromPath(app.getAppPath() + '/src/ui/assets/logo.png') }];
            };
            const orig = global.fetch;
            global.fetch = async (url, options) => {
                if (!String(url).startsWith('https://api.openai.com/')) return orig(url, options);
                global.qaReasoning = JSON.parse(options.body).reasoning;
                global.qaCalls++;
                const answer = global.qaCalls === 1 ? 'Hidden response' : 'Visible response';
                await new Promise(resolve => setTimeout(resolve, 950));
                return new Response('data: ' + JSON.stringify({ type: 'response.output_text.delta', delta: answer }) + '\n\ndata: [DONE]\n\n', {
                    status: 200,
                    headers: { 'Content-Type': 'text/event-stream' },
                });
            };
            for (const w of BrowserWindow.getAllWindows()) {
                for (const t of ['show', 'hide']) w.on(t, () => global.qaShows.push(w.webContents.getURL().split('/').at(-1) + ' ' + t));
            }
        });
        await header.locator('.ask-action').click();
        ask = await panel(app, 'ask');
        await ask.getByLabel('Question').waitFor();
        await shot(ask, 'question');
        await ask.getByLabel('Question').fill('Test screenshot');
        await ask.locator('.submit-btn').click();
        await wait(120);
        await header.evaluate(() => window.api.settingsView.setResourceMode('memory'));
        await header.locator('.hide').click();
        await wait(3650);
        log('during hide', JSON.stringify(await app.evaluate(() => [global.qaCalls, global.qaShots, global.qaShows])));
        assert.ok((await vis()).every(([, v]) => !v));
        assert.equal(await app.evaluate(() => global.qaShots), 1);
        assert.deepEqual(await app.evaluate(() => global.qaReasoning), { effort: 'medium' });
        await app.evaluate(() => global.qaReq('./src/features/shortcuts/shortcutsService').toggleAllWindowsVisibility(true));
        await wait(350);
        await wait(850);
        log(
            'ask sizes',
            JSON.stringify(
                await ask.evaluate(() => {
                    const root = document.querySelector('pickle-glass-app').shadowRoot.querySelector('ask-view').shadowRoot;
                    return [...root.querySelectorAll('.response-header,.response-container,.text-input-container')].map(e => [
                        e.offsetHeight,
                        e.scrollHeight,
                        e.textContent.trim().slice(0, 20),
                        window.innerHeight,
                    ]);
                })
            )
        );
        await shot(ask, 'reply');
        assert.ok(await ask.evaluate(() => innerHeight > 135));
        await ask.getByText('Hidden response', { exact: false }).first().waitFor();
        await header.evaluate(() => window.api.settingsView.setResourceMode('balanced'));
        await app.evaluate(() => {
            global.qaShows = [];
        });
        if (!(await ask.getByLabel('Question').isVisible())) await header.locator('.ask-action').click();
        await ask.getByLabel('Question').fill('Test plain');
        await ask.locator('input[type=checkbox]').uncheck();
        await ask.locator('.submit-btn').click();
        await ask.getByText('Visible response', { exact: false }).first().waitFor();
        assert.equal(await app.evaluate(() => global.qaShots), 1);
        assert.deepEqual(await app.evaluate(() => global.qaShows), []);
        await button(ask, 'Close answer').click();
        log('ask visibility OK');
        await button(header, 'Listen').click();
        assert.ok(listen.isClosed());
        listen = await panel(app, 'listen');
        await mockInputs();
        const reopenedModel = combo(listen, 'Model');
        await reopenedModel.waitFor();
        assert.equal(await selected(combo(listen, 'Reasoning effort')), 'high');
        assert.equal(await selected(combo(listen, 'Noise filter')), 'near_field');
        await choose(reopenedModel, 'gpt-realtime');
        await choose(combo(listen, 'Noise filter'), 'off');
        await choose(combo(listen, 'Audio source'), 'system');
        await button(listen, 'Start Realtime').click();
        await listen.getByText(/^● /).waitFor();
        assert.equal(config.reasoning, undefined);
        assert.equal(config.audio.input.noise_reduction, null);
        assert.equal(await button(listen, 'Mute mic').count(), 0);
        assert.equal(await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Ctrl+Alt+B')), false);
        await button(listen, 'Mute system audio').click();
        await listen.getByText('System audio muted').waitFor();
        await button(listen, 'Unmute system audio').click();
        await listen.getByText('System audio on').waitFor();
        await button(listen, 'Stop').click();
        await button(listen, 'Done').click();
        await button(header, 'Listen').click();
        await button(listen, 'Transcript').click();
        await choose(combo(listen, 'Audio source'), 'mic');
        await choose(combo(listen, 'Language'), 'ru');
        await button(listen, 'Start transcript').click();
        await listen.getByText(/^● /).waitFor();
        assert.equal(config.type, 'transcription');
        assert.equal(await button(listen, 'Mute system audio').count(), 0);
        assert.equal(await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Ctrl+Alt+N')), false);
        assert.equal(config.reasoning, undefined);
        assert.equal(config.audio.input.noise_reduction, undefined);
        assert.equal(config.audio.input.transcription.language, 'ru');
        send({ type: 'conversation.item.input_audio_transcription.completed', transcript: 'Проба записи' });
        await listen
            .getByText(/Проба записи/)
            .first()
            .waitFor();
        await shot(listen, 'transcript');
        await button(listen, 'Stop').click();
        await button(listen, 'Done').click();
        log('transcript OK');

        if (web) {
            await button(web, 'Delete').click();
            await button(web, 'Confirm delete').click();
            await web.getByText('Deleted').waitFor();
            log('deleted');
        }
        assert.deepEqual(errors, []);
        log('overlay checks passed');
    } catch (e) {
        console.error('Failed at', step, e, JSON.stringify(await vis()), errors);
        for (const p of [web, listen, header, settings, ask, editor])
            if (p)
                await shot(
                    p,
                    'failure-' +
                        (p === web
                            ? 'web'
                            : p
                                  .url()
                                  .split('/')
                                  .at(-1)
                                  .replace(/[^a-z]/gi, ''))
                ).catch(() => {});
        console.error(
            output
                .join('')
                .split('\n')
                .filter(l => /err|fail|warn|not |listen|capture/i.test(l))
                .slice(-22)
                .join('\n')
                .slice(-2100)
        );
        process.exitCode = 1;
    } finally {
        for (const socket of server.clients) socket.terminate();
        server.close();
        await browser?.close();
        await app.close();
        try {
            if (!process.exitCode) {
                const next = await launch(!process.argv.includes('--package'), profile);
                try {
                    const head = await next.app.firstWindow({ timeout: 30000 });
                    await button(head, 'Listen').waitFor();
                    await wait(750);
                    const state = await next.app.evaluate(({ BrowserWindow, globalShortcut }) => ({
                        visible: BrowserWindow.getAllWindows().some(w => w.isVisible()),
                        toggle: globalShortcut.isRegistered('Ctrl+Alt+H'),
                    }));
                    assert.deepEqual(state, { visible: false, toggle: true });
                    await head.evaluate(() => window.api.mainHeader.sendToggleAllWindowsVisibility());
                    await wait(300);
                    assert.ok(await next.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(w => w.isVisible())));
                    assert.equal(
                        await head.evaluate(async () => (await window.api.settingsView.getCurrentShortcuts()).toggleMicrophone),
                        'Ctrl+Alt+B'
                    );
                    log('background, key persistence and shortcuts OK');
                } finally {
                    await next.app.close();
                }
            }
        } finally {
            fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
        }
    }
}
run().catch(e => {
    console.error(e);
    process.exitCode = 1;
});
