const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch, close, panel } = require('./check-package');

const dev = process.argv.includes('--dev');
async function check() {
    let { app, profile, errors, output } = await launch(dev);
    try {
        const first = await app.firstWindow();
        await first.getByRole('button', { name: 'Skip for now' }).click({ timeout: 18000 });
        const settings = await panel(app, 'settings');
        await settings.getByRole('button', { name: 'Close settings' }).click();
        await close(app);
        ({ app, errors, output } = await launch(dev, profile));
        const header = await app.firstWindow();
        await header.getByRole('button', { name: 'Settings', expanded: false }).waitFor({ timeout: 15000 });
        await app.evaluate(async ({ app, BrowserWindow, desktopCapturer, nativeImage, screen }) => {
            const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
            const keys = req('./src/features/shortcuts/shortcutsService');
            const ask = req('./src/features/ask/askService');
            const qa = global.qa = { keys, ask, shown: 0, captures: 0, requests: 0 };
            const watch = w => w.on('show', () => qa.shown++);
            BrowserWindow.getAllWindows().forEach(watch);
            app.on('browser-window-created', (_, w) => watch(w));
            const register = keys._registerShortcutSafe.bind(keys);
            keys._registerShortcutSafe = (key, fn, label) => {
                if (key === keys.getDefaultKeybinds().nextStep) qa.send = fn;
                if (key === keys.getDefaultKeybinds().toggleVisibility) qa.toggle = fn;
                return register(key, fn, label);
            };
            desktopCapturer.getSources = async () => {
                qa.captures++;
                return [{ display_id: String(screen.getPrimaryDisplay().id),
                    thumbnail: nativeImage.createFromBitmap(Buffer.alloc(16 * 16 * 4, 225), { width: 16, height: 16 }) }];
            };
            req('./src/features/common/services/modelStateService').getCurrentModelInfo = async () =>
                qa.noModel ? null : { provider: 'device', model: 'lmstudio:qa', vision: true, apiKey: 'local' };
            req('./src/features/common/ai/providers/device').createStreamingLLM = () => ({
                streamChat: async messages => {
                    const content = messages.at(-1).content;
                    if (!content[1]?.image_url?.url?.startsWith('data:image/jpeg;base64,')) throw Error('Missing screenshot');
                    qa.requests++;
                    if (qa.delay) await new Promise(resolve => { qa.finish = resolve; });
                    return new Response('data: ' + JSON.stringify({ delta: 'Saved answer ' + qa.requests }) + '\n\n');
                },
            });
            await keys.registerShortcuts();
            if (!qa.send || !qa.toggle) throw Error('Missing background shortcuts');
        });
        const state = () => app.evaluate(({ BrowserWindow }) => {
            const qa = global.qa;
            return [qa.shown, BrowserWindow.getAllWindows().some(w => w.isVisible()), qa.captures, qa.requests];
        });
        assert.deepEqual(await state(), [0, false, 0, 0]);
        assert.equal(await app.evaluate(async () => (await global.qa.ask.sendMessage('test')).success), false);
        await app.evaluate(async () => {
            const qa = global.qa;
            await Promise.all([qa.send(), qa.send()]);
        });
        assert.deepEqual(await state(), [0, false, 1, 1]);
        await app.evaluate(() => global.qa.toggle());
        const ask = await panel(app, 'ask');
        await ask.getByText('Saved answer 1', { exact: true }).waitFor();
        const visible = () => app.evaluate(() => global.qa.keys.windowPool.get('ask')?.isVisible());
        assert.ok(await visible());
        await ask.getByRole('button', { name: 'Close answer' }).click();
        await header.locator('.hide').click();
        await app.evaluate(async () => {
            const qa = global.qa;
            qa.shown = 0;
            qa.delay = true;
            await new Promise(resolve => setTimeout(resolve, 500));
            qa.pending = qa.send();
            for (let i = 0; i < 80 && !qa.finish; i++) await new Promise(resolve => setTimeout(resolve, 50));
            if (!qa.finish) throw Error('Background stream never started');
        });
        assert.deepEqual(await state(), [0, false, 2, 2]);
        await app.evaluate(async () => {
            await global.qa.toggle();
            global.qa.finish();
            await global.qa.pending;
        });
        assert.ok(await visible());
        await ask.getByText('Saved answer 2', { exact: true }).waitFor();
        await header.locator('.hide').click();
        await app.evaluate(async () => {
            const qa = global.qa;
            qa.shown = 0;
            qa.noModel = true;
            await new Promise(resolve => setTimeout(resolve, 500));
            await qa.send();
        });
        assert.deepEqual(await state(), [0, false, 2, 2]);
        await app.evaluate(() => global.qa.toggle());
        await ask.getByText('No model connected', { exact: true }).waitFor();
        assert.deepEqual(errors, []);
        console.log('Passed background startup, explicit Ask shortcut, duplicate keys, no flashes, restore during and after a response and missing model.');
    } catch (error) {
        console.error(errors, output.slice(-10).join('').slice(-1000));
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
