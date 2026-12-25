const { launch, close, panel } = require('./check-package');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function checkPageChanges(app, header) {
    const images = await header.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        function frame(heading, body, clock) {
            ctx.fillStyle = '#f1f3f5';
            ctx.fillRect(0, 0, 1280, 720);
            ctx.fillStyle = 'white';
            ctx.fillRect(180, 100, 920, 520);
            ctx.fillStyle = '#1c2538';
            ctx.font = '18px Arial';
            ctx.fillText('Project settings', 228, 166);
            ctx.fillText(clock, 1000, 166);
            ctx.fillText(body, 228, 285);
            ctx.font = 'bold 28px Arial';
            ctx.fillText(heading, 228, 240);
            ctx.fillStyle = '#065d52';
            ctx.fillRect(890, 510, 160, 60);
            ctx.fillStyle = 'white';
            ctx.font = '22px Arial';
            ctx.fillText('Save', 944, 548);
            return canvas.toDataURL();
        }
        return [
            frame('Edit the project name', 'Changes apply to this workspace and all its documents.', '10:25'),
            frame('Edit the project name', 'Changes apply to this workspace and all its documents.', '10:26'),
            frame('Update your time zone', 'Choose the default time for reminders and new events.', '10:27'),
        ];
    });
    const demo = await app.evaluate(({ nativeImage }, images) => {
        const { changed } = global.qa.req('./src/features/listen/liveGuide');
        const [first, time, next] = images.map(url => {
            const image = nativeImage.createFromDataURL(url);
            return [1, 3].map(scale => image.resize({ width: 160 * scale, height: 90 * scale, quality: 'good' }).toBitmap());
        });
        return {
            clock: changed(first[0], time[0], first[1], time[1]),
            text: changed(first[0], next[0]),
            fine: changed(first[0], first[0], first[1], next[1]),
        };
    }, images);
    if (process.argv.includes('--snapshots')) fs.writeFileSync('output/screens/guide-example.png', Buffer.from(images[0].split(',')[1], 'base64'));
    assert.equal(demo.clock, false, 'A timer alone must not trigger a new screenshot request');
    assert.equal(demo.text, true, 'Missed a change of heading and text on the same page');
    assert.equal(demo.fine, true, 'Missed new text when the small previews looked alike');
}

async function checkLayout(app, page, save, name) {
    const change = factor => app.evaluate(({ BrowserWindow }, zoom) => {
        const panel = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('view=listen'));
        panel.webContents.setZoomFactor(zoom);
    }, factor);
    const session = await page.context().newCDPSession(page);
    const tree = await session.send('Accessibility.getFullAXTree');
    const controls = tree.nodes.filter(n => n.role?.value === 'button' || n.role?.value === 'combobox');
    assert.ok(controls.length >= 4 && controls.every(n => n.name?.value), 'Unnamed guide control');
    await session.detach();
    for (const factor of [1, 1.25, 1.35, 2]) {
        await change(factor);
        await pause(140);
        const layout = await page.locator('listen-view').evaluate(host => {
            const root = host.shadowRoot;
            const section = root.querySelector('section');
            const overflow = section.scrollWidth - section.clientWidth;
            const clipped = [...root.querySelectorAll('button, .guide-note, .guide-head, .guide-body')]
                .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className || el.innerText);
            return { width: innerWidth, height: innerHeight, overflow, clipped, scroll: section.scrollHeight - section.clientHeight };
        });
        assert.ok(layout.overflow <= 1 && !layout.clipped.length, JSON.stringify(layout));
        if (factor === 1) assert.ok(layout.scroll < 2, JSON.stringify(layout));
        if (factor !== 1) await save(name + '-' + factor);
    }
    await change(1);
    await pause(100);
}

async function check() {
    const { app, errors, profile, output } = await launch(process.argv.includes('--dev'));
    let listen, header;
    const save = async name => {
        if (!process.argv.includes('--snapshots')) return;
        fs.mkdirSync('output/screens', { recursive: true });
        const page = await app.browserWindow(listen);
        const bytes = await page.evaluate(async win => (await win.webContents.capturePage()).toPNG().toString('base64'));
        fs.writeFileSync(path.resolve('output/screens', name + '.png'), Buffer.from(bytes, 'base64'));
        await page.dispose();
    };
    const activate = async () => {
        await button(header, 'Listen').click();
        listen = await panel(app, 'listen');
        await button(listen, 'Live guide').click();
        await button(listen, 'Start Live guide').waitFor();
    };
    const start = () => button(listen, 'Start Live guide').click();
    const choose = async option => {
        await listen.getByRole('combobox', { name: 'Audio source' }).click();
        await listen.getByRole('option', { name: option, exact: true }).click();
    };
    try {
        header = await app.firstWindow();
        await button(header, 'Skip for now').click({ timeout: 20000 });
        const settings = await panel(app, 'settings');
        await button(settings, 'Close settings').click();
        await activate();
        assert.equal(await button(listen, 'Start Live guide').isDisabled(), true);
        await save('empty');
        await button(listen, 'Close Listen').click();
        await app.evaluate(({ app, BrowserWindow }) => {
            const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
            global.qa = { req, captures: 0, requests: [], color: 0, speech: null, ignored: false, protection: [] };
            const protect = BrowserWindow.prototype.setContentProtection;
            BrowserWindow.prototype.setContentProtection = function (enabled) {
                if (this.getTitle() === 'Glass Live guide') global.qa.protection.push([enabled, this.isVisible()]);
                return protect.call(this, enabled);
            };
            const original = BrowserWindow.prototype.setIgnoreMouseEvents;
            BrowserWindow.prototype.setIgnoreMouseEvents = function (flag, ...args) {
                if (this.getTitle() === 'Glass Live guide') global.qa.ignored = flag;
                return original.call(this, flag, ...args);
            };
            const device = req('./src/features/settings/deviceSettings');
            device.enabled = () => true;
            device.models = () => [{ id: 'lmstudio:qa', name: 'Local vision', vision: true }, { id: 'lmstudio:text', name: 'Text only' }];
            req('./src/features/common/services/modelStateService').getSelectedModels = async () => ({ llm: 'lmstudio:qa', stt: global.qa.speech });
            const capture = req('./src/features/common/services/screenCapture');
            const displays = capture.displays;
            capture.displays = () => displays().map((display, i) => ({ ...display, name: 'Display ' + (i + 1) }));
            capture.captureScreen = async id => {
                global.qa.captures++;
                return { displayId: id, base64: 'YWJj', sample: Buffer.alloc(160 * 90 * 4, global.qa.color) };
            };
            req('./src/features/common/ai/providers/device').answer = async function* (opts, messages) {
                const data = messages[1].content;
                if (opts.model !== 'lmstudio:qa' || data[1].image_url.url !== 'data:image/jpeg;base64,YWJj') throw Error('Wrong model or frame');
                global.qa.requests.push(JSON.parse(data[0].text));
                const step = global.qa.color === 0 ? {
                    hint: 'Use sum to add the prices. Type this line inside the function.',
                    box: [160, 620, 480, 657], text: 'return sum(prices)', task: 'Add prices',
                } : { hint: 'Run the function to check the total.', box: [880, 5, 996, 65], text: '', task: 'Check the total' };
                yield JSON.stringify(step);
            };
        });
        await checkPageChanges(app, header);
        await activate();
        await listen.getByText('Local vision', { exact: true }).first().waitFor();
        await choose('Microphone');
        assert.equal(await button(listen, 'Start Live guide').isDisabled(), true);
        await save('missing-speech');
        await choose('Screen only');
        assert.equal(await app.evaluate(() => global.qa.captures), 0);
        await listen.getByLabel('Goal (optional)').fill('Help me finish the total function');
        await listen.keyboard.press('Shift+Tab');
        assert.equal(await listen.getByRole('combobox', { name: 'Audio source' }).evaluate(el => el.matches(':focus-visible')), true);
        await listen.keyboard.press('Tab');
        await listen.keyboard.press('End');
        await listen.getByLabel('Goal (optional)').blur();
        await save('setup');
        if (process.argv.includes('--layout')) await checkLayout(app, listen, save, 'setup');
        await listen.evaluate(() => { navigator.clipboard.writeText = async value => { window.qaCopied = value; }; });
        await start();
        await button(listen, 'Copy text').waitFor();
        await save('active');
        if (process.argv.includes('--layout')) await checkLayout(app, listen, save, 'active');
        const overlay = app.windows().find(page => page.url().endsWith('/overlay.html'));
        assert.ok(overlay);
        await overlay.locator('#line').waitFor();
        assert.equal(await overlay.locator('#line').textContent(), 'return sum(prices)');
        assert.equal(await overlay.locator('#target').isHidden(), true);
        assert.equal(await overlay.locator('#label').isHidden(), true);
        const line = await overlay.locator('#line').evaluate(element => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
                offset: [rect.x - .16 * innerWidth, rect.y + rect.height / 2 - .6385 * innerHeight],
                background: style.backgroundColor, border: style.borderWidth, shadow: style.boxShadow,
            };
        });
        assert.ok(line.offset.every(x => Math.abs(x) <= 1), JSON.stringify(line));
        assert.equal(line.background, 'rgba(0, 0, 0, 0)');
        assert.equal(line.border, '0px');
        assert.equal(line.shadow, 'none');
        const protection = () => app.evaluate(() => global.qa.protection);
        const toggle = () => header.evaluate(() => window.api.settingsView.toggleContentProtection());
        assert.deepEqual(await protection(), [[true, false]]);
        assert.equal(await toggle(), false);
        assert.equal(await toggle(), true);
        assert.deepEqual(await protection(), [[true, false], [false, true], [true, true]]);
        const getOverlay = () => app.evaluate(({ BrowserWindow, screen }) => {
            const win = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/overlay.html'));
            return win ? {
                visible: win.isVisible(), focus: win.isFocused(), ignored: global.qa.ignored,
                display: screen.getPrimaryDisplay().bounds, bounds: win.getBounds(),
            } : null;
        });
        if (process.platform === 'win32') {
            const windows = await Promise.all([header, listen, overlay].map(page => app.browserWindow(page)));
            for (const win of windows) await win.evaluate(w => w.setAlwaysOnTop(false));
            const restored = async () => (await Promise.all(windows.map(win =>
                win.evaluate(w => w.isVisible() && w.isAlwaysOnTop())))).every(Boolean);
            for (let i = 0; i < 35 && !await restored(); i++) await pause(100);
            assert.ok(await restored(), 'The toolbar, Listen and Live guide should recover their level together');
        }
        const state = await getOverlay();
        assert.equal(state.focus, false);
        assert.equal(state.ignored, true);
        assert.equal(state.visible, true);
        for (const key of ['x', 'y', 'width', 'height']) {
            assert.ok(Math.abs(state.bounds[key] - state.display[key]) <= 1, JSON.stringify(state));
        }
        assert.equal(await app.evaluate(() => global.qa.requests[0].goal), 'Help me finish the total function');
        await button(listen, 'Copy text').click();
        await button(listen, 'Copied').waitFor();
        assert.equal(await listen.evaluate(() => window.qaCopied), 'return sum(prices)');
        const requests = () => app.evaluate(() => global.qa.requests.length);
        const beforeToggle = await requests();
        await button(listen, 'Hide highlight').click();
        await button(listen, 'Show highlight').waitFor();
        assert.equal((await getOverlay()).visible, false);
        await button(listen, 'Show highlight').click();
        await button(listen, 'Hide highlight').waitFor();
        assert.equal((await getOverlay()).visible, true);
        assert.equal(await overlay.locator('#line').textContent(), 'return sum(prices)');
        assert.equal(await requests(), beforeToggle);
        await button(listen, 'Pause screen').click();
        await button(listen, 'Resume screen').waitFor();
        const count = () => app.evaluate(() => global.qa.captures);
        const paused = await count();
        await save('paused');
        await pause(1800);
        assert.equal(await count(), paused);
        await button(listen, 'Resume screen').click();
        await button(listen, 'Hide highlight').waitFor();
        await app.evaluate(() => { global.qa.color = 220; });
        await button(listen, 'Copy step').waitFor({ timeout: 12000 });
        await overlay.getByText('Glass · Next step').waitFor();
        assert.equal(await overlay.locator('#line').isHidden(), true);
        const bounds = await overlay.locator('#target').evaluate(async element => {
            await Promise.all(element.getAnimations().map(animation => animation.finished));
            const target = element.getBoundingClientRect();
            return [target.x - Math.max(4, .88 * innerWidth - 4), target.y - Math.max(4, .005 * innerHeight - 4)];
        });
        assert.ok(bounds.every(x => Math.abs(x) <= 1), JSON.stringify(bounds));
        assert.equal(await app.evaluate(() => global.qa.requests.at(-1).task), 'Add prices');
        assert.equal(await overlay.evaluate(() => {
            const label = document.getElementById('label').getBoundingClientRect();
            return label.right <= innerWidth && label.bottom <= innerHeight && label.top >= 0;
        }), true);
        await save('next');
        await app.evaluate(() => { global.qa.req('./src/features/common/ai/providers/device').answer = async function* () {
            yield 'The file is ready.';
        }; });
        await listen.getByRole('button', { name: /Check now/ }).click();
        await listen.getByText(/4 snapshots/).waitFor();
        await listen.getByText(/No target located/).waitFor();
        assert.equal((await getOverlay()).visible, false);
        await button(listen, 'Stop').click();
        await button(listen, 'Done').waitFor();
        assert.equal(await getOverlay(), null);
        await save('stopped');
        await button(listen, 'Done').click();
        assert.equal(await toggle(), false);
        assert.equal((await protection()).length, 3);
        await app.evaluate(() => {
            global.qa.speech = 'whisper-tiny';
            global.qa.req('./src/features/common/ai/providers/device').answer = async function* (_options, messages) {
                global.qa.requests.push(JSON.parse(messages[1].content[0].text));
                yield '{"hint":"Run the function to check the total.","box":[880,5,996,65]}';
            };
            const { WhisperProvider } = global.qa.req('./src/features/common/ai/providers/whisper');
            WhisperProvider.prototype.createSTT = async ({ callbacks }) => {
                global.qa.callbacks = callbacks;
                return { sendRealtimeInput() {}, close() {} };
            };
        });
        await activate();
        await choose('Microphone');
        await listen.evaluate(() => {
            const audio = new AudioContext();
            navigator.mediaDevices.getUserMedia = async () => audio.createMediaStreamDestination().stream;
        });
        assert.equal(await listen.getByLabel('Goal (optional)').inputValue(), '');
        await save('mic-setup');
        if (process.argv.includes('--layout')) await checkLayout(app, listen, save, 'voice');
        await start();
        await button(listen, 'Copy step').waitFor();
        assert.deepEqual((await protection()).at(-1), [false, false]);
        assert.equal(await toggle(), true);
        assert.deepEqual((await protection()).at(-1), [true, true]);
        await button(listen, 'Mute mic').click();
        await button(listen, 'Unmute mic').click();
        await app.evaluate(() => {
            global.qa.callbacks.onspeech('q');
            global.qa.callbacks.onmessage({ id: 'q', text: 'Which button should I use?' });
        });
        await listen.getByText(/2 snapshots/).waitFor({ timeout: 12000 });
        assert.deepEqual(await app.evaluate(() => global.qa.requests.at(-1).speech), ['Which button should I use?']);
        await save('voice-active');
        await button(listen, 'Pause screen').click();
        await listen.getByText('Audio continues while the screen is paused.').waitFor();
        await button(listen, 'Resume screen').click();
        await listen.getByText('Screen read', { exact: true }).waitFor();
        await app.evaluate(() => {
            const qa = global.qa;
            const shortcuts = qa.req('./src/features/shortcuts/shortcutsService');
            const register = shortcuts._registerShortcutSafe.bind(shortcuts);
            shortcuts._registerShortcutSafe = (key, fn, label) => {
                if (label === 'toggleHighlight') {
                    if (key !== shortcuts.getDefaultKeybinds().toggleHighlight) throw Error('Wrong highlight shortcut');
                    qa.highlight = fn;
                }
                return register(key, fn, label);
            };
            return shortcuts.registerShortcuts();
        });
        const panelsVisible = () => app.evaluate(() => [...global.qa.req('./src/window/windowManager').windowPool.values()].some(win => win.isVisible()));
        const restore = () => app.evaluate(() => global.qa.req('./src/features/shortcuts/shortcutsService').toggleAllWindowsVisibility(true));
        const hiddenRequests = await requests();
        await app.evaluate(() => { global.qa.highlight = null; });
        await header.locator('.hide').click();
        await pause(250);
        assert.equal(await panelsVisible(), false);
        assert.ok((await getOverlay()).visible);
        assert.equal(await app.evaluate(() => global.qa.req('./src/features/listen/listenService').active.guide.paused), false);
        const hiddenCaptures = await count();
        await app.evaluate(async () => { await global.qa.highlight(); await global.qa.highlight(); });
        assert.equal((await getOverlay()).visible, false);
        await app.evaluate(() => { global.qa.color = 40; });
        for (let i = 0; i < 80 && await requests() === hiddenRequests; i++) await pause(100);
        assert.equal(await requests(), hiddenRequests + 1);
        assert.ok(await count() > hiddenCaptures);
        await pause(700);
        assert.equal((await getOverlay()).visible, false);
        assert.equal(await panelsVisible(), false);
        await app.evaluate(() => global.qa.highlight());
        assert.ok((await getOverlay()).visible);
        assert.equal(await panelsVisible(), false);
        await restore();
        await listen.getByText('Screen read', {exact:true}).waitFor();
        assert.equal(await requests(), hiddenRequests + 1);
        assert.ok((await getOverlay()).visible);
        await button(listen,'Pause screen').click();
        await button(listen, 'Resume screen').waitFor();
        const pausedCount = await count();
        await header.locator('.hide').click();
        await pause(900);
        await app.evaluate(() => { global.qa.color = 155; });
        await pause(800);
        assert.equal(await count(), pausedCount);
        assert.equal((await getOverlay()).visible, false);
        await restore();
        await button(listen,'Resume screen').waitFor();
        assert.equal(await requests(), hiddenRequests + 1);
        await button(listen,'Stop').click();
        await button(listen, 'Done').click();
        await activate();
        await start();
        await button(listen, 'Copy step').waitFor();
        await header.locator('.ask-action').click();
        const ask = await panel(app, 'ask');
        await ask.getByLabel('Question', { exact: true }).waitFor();
        await app.evaluate(() => {
            const qa = global.qa;
            const shortcuts = qa.req('./src/features/shortcuts/shortcutsService');
            const register = shortcuts._registerShortcutSafe.bind(shortcuts);
            shortcuts._registerShortcutSafe = (key, fn, label) => {
                if (key === shortcuts.getDefaultKeybinds().toggleVisibility) qa.hotkey = fn;
                return register(key, fn, label);
            };
            const windows = qa.req('./src/window/windowManager').windowPool;
            qa.shown = [];
            qa.focused = [];
            qa.hidden = [];
            qa.before = [...windows].filter(([, win]) => win.isVisible()).map(([name]) => name);
            for (const [name, win] of windows) {
                win.on('show', () => qa.shown.push(name));
                win.on('focus', () => qa.focused.push(name));
                win.on('hide', () => qa.hidden.push(name));
            }
            const device = qa.req('./src/features/common/ai/providers/device');
            const answer = device.answer;
            device.answer = async function* () {
                device.answer = answer;
                await new Promise(resolve => { qa.finish = resolve; });
                yield '{"hint":"Late response","box":[10,10,40,40]}';
            };
            return shortcuts.registerShortcuts();
        });
        await listen.getByRole('button', { name: /Check now/ }).click();
        await listen.getByText('Reading screen…', { exact: true }).waitFor();
        const burst = await app.evaluate(async () => {
            const qa = global.qa;
            const pool = qa.req('./src/window/windowManager').windowPool;
            await qa.hotkey();
            await qa.hotkey();
            qa.color = 25;
            qa.finish();
            return [...pool].filter(([, win]) => win.isVisible()).map(([name]) => name);
        });
        assert.deepEqual(burst, [], 'A repeated hide shortcut reopened Glass');
        await pause(650);
        assert.deepEqual(await app.evaluate(() => global.qa.shown), []);
        assert.equal(await listen.getByText('Late response').count(), 0);
        await app.evaluate(() => {
            global.qa.focused = [];
            global.qa.hidden = [];
            return global.qa.hotkey();
        });
        await pause(500);
        await app.evaluate(() => global.qa.hotkey());
        await pause(160);
        const restored = await app.evaluate(() => {
            const { shown, hidden, focused, before } = global.qa;
            return { shown, hidden, focused, before };
        });
        assert.deepEqual(restored.shown.sort(), restored.before.sort());
        assert.deepEqual(restored.hidden, []);
        if (process.platform === 'win32') assert.deepEqual(restored.focused, []);
        await listen.getByText('Screen read', { exact: true }).waitFor();
        await listen.getByText('Run the function to check the total.', { exact: true }).waitFor();
        assert.equal(await listen.getByText('Late response').count(), 0);
        assert.ok(await app.evaluate(() => !!global.qa.req('./src/features/listen/listenService').active));
        await button(listen, 'Stop').click();
        await button(listen, 'Done').waitFor();
        assert.equal(await app.evaluate(() => !!global.qa.req('./src/features/listen/listenService').active), false);
        assert.deepEqual(errors, []);
        console.log('Passed Live guide capture protection, inline text, highlight, focus, copy, pause, screen updates, voice, mute, stop and hide.');
    } catch (error) {
        console.error(errors, output.slice(-8).join('').slice(-1000));
        if (listen && !listen.isClosed()) await save('error').catch(() => {});
        throw error;
    } finally {
        await close(app);
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    }
}
check().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
