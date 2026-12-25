const { _electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

function executable() {
    const file = {
        win32: 'win-unpacked/Glass.exe',
        darwin: (process.arch === 'arm64' ? 'mac-arm64' : 'mac') + '/Glass.app/Contents/MacOS/Glass',
        linux: 'linux-unpacked/pickle-glass',
    }[process.platform];
    return path.resolve('dist', file);
}

async function launch(dev = false, reuseProfile) {
    const profile = reuseProfile || fs.mkdtempSync(path.join(os.tmpdir(), 'glass-qa-'));
    const env = { ...process.env, NODE_ENV: 'production' };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.PORTKEY_API_KEY;
    const app = await _electron.launch({
        executablePath: dev ? require('electron') : executable(),
        args: [...(dev ? ['.'] : []), '--user-data-dir=' + profile, ...(reuseProfile ? ['--background'] : []), '--disable-gpu', '--no-sandbox'],
        env,
        timeout: 45000,
    });
    const output = [];
    const collect = chunk => output.push(chunk.toString().slice(-800));
    app.process().stdout.on('data', collect);
    app.process().stderr.on('data', collect);
    const errors = [];
    app.on('window', page => {
        page.setDefaultTimeout(8000);
        page.on('pageerror', e => errors.push(e.message));
    });
    return { app, profile, errors, output };
}

async function close(app) {
    const pid = await app.evaluate(() => process.pid);
    await app.evaluate(({ app }) => { setImmediate(() => app.quit()); });
    for (let attempt = 0; attempt < 150; attempt++) {
        try { process.kill(pid, 0); } catch (error) {
            if (error.code === 'ESRCH') return;
            throw error;
        }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('The native application did not exit after closing.');
}

async function panel(app, name) {
    const matches = page => !page.isClosed() && page.url().includes('view=' + name);
    for (let attempt = 0; attempt < 160; attempt++) {
        const page = app.windows().find(matches);
        if (page) {
            await page.locator(name + '-view').waitFor({ state: 'attached' });
            return page;
        }
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Panel did not open: ' + name);
}

async function checkPointer(page) {
    const changed = await page.locator('*').evaluateAll(elements => elements
        .filter(el => el.getClientRects().length && getComputedStyle(el).cursor !== 'default')
        .map(el => [el.localName, el.id, getComputedStyle(el).cursor]).slice(0, 5));
    assert.deepEqual(changed, [], 'Glass controls, selectable text and fields should keep the arrow pointer');
}

async function checkAsk(app, header) {
    const shortcut = await header.evaluate(async () => (await window.api.settingsView.getCurrentShortcuts()).nextStep);
    await header.locator('.ask-action').click();
    const ask = await panel(app, 'ask');
    await ask.getByPlaceholder('Ask a question (' + shortcut).waitFor();
    const view = ask.locator('ask-view');
    await view.evaluate(el => {
        el.showTextInput = false;
        el.isStreaming = true;
        el.currentResponse = 'A paragraph with **text** and `code`.\n\n'.repeat(60);
    });
    await ask.waitForFunction(() => innerHeight > 350);
    await view.evaluate(el => {
        el.shadowRoot.getElementById('responseContainer').scrollTop = 90;
        el.currentResponse += 'Last paragraph.\n';
        el.isStreaming = false;
        el.showTextInput = true;
    });
    await ask.getByLabel('Question', { exact:true }).waitFor();
    await view.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const bounds = await view.evaluate(el => {
        const root = el.shadowRoot;
        return {
            top: root.querySelector('.response-header').getBoundingClientRect().top,
            bottom: innerHeight - root.querySelector('.submit-btn').getBoundingClientRect().bottom,
            position: root.getElementById('responseContainer').scrollTop,
        };
    });
    assert.ok(bounds.top >= -1 && bounds.bottom >= -1 && Math.abs(bounds.position - 90) < 2, JSON.stringify(bounds));
    await checkPointer(ask);
    await ask.getByRole('button', { name: 'Close answer' }).click();
}

async function checkAskClickThrough(app) {
    const settings = await panel(app, 'settings');
    await settings.getByRole('button', { name: 'Controls', exact: true }).click();
    const name = 'Pass clicks through Ask and Listen';
    const match = settings.getByRole('checkbox', { name: 'Match the cursor to the app below' });
    assert.deepEqual(await settings.evaluate(() => window.api.settingsView.getPointerMatch()), { available: true, enabled: false });
    const header = await app.firstWindow();
    assert.equal(await header.getByRole('button', { name }).count(), 0);
    const cursor = { name: 'Match cursor', exact: true };
    await header.getByRole('button', { ...cursor, pressed: false }).click();
    await settings.getByRole('checkbox', { name: 'Match the cursor to the app below', checked: true }).waitFor();
    await header.getByRole('button', { ...cursor, pressed: true }).waitFor();
    assert.equal(await settings.getByRole('checkbox', { name }).isChecked(), false);
    await match.uncheck();
    await header.getByRole('button', { ...cursor, pressed: false }).waitFor();
    await settings.getByRole('checkbox', { name, checked: false }).check();
    await settings.waitForFunction(async () => (await window.api.clickThrough.get()).enabled);
    await header.locator('.settings-button.passing').waitFor();
    await checkPointer(header);
    await checkPointer(settings);
    const states = await app.evaluate(async ({ app }) => {
        const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
        const shortcuts = req('./src/features/shortcuts/shortcutsService');
        const ask = req('./src/features/ask/askService');
        const win = await req('./src/window/windowManager').ensureFeatureWindow('ask');
        const state = () => ({ visible: win.isVisible(), focused: win.isFocused() });
        try {
            await ask.toggleAskButton();
            await new Promise(resolve => setImmediate(resolve));
            const opened = state();
            await shortcuts.toggleAllWindowsVisibility(false);
            const hidden = state();
            await shortcuts.toggleAllWindowsVisibility(true);
            return [opened, hidden, state()];
        } finally {
            await ask.closeAskWindow();
            shortcuts.toggleClickThrough();
        }
    });
    await settings.getByRole('checkbox', { name, checked: false }).waitFor();
    await header.locator('.listen-button').click();
    const listen = await panel(app, 'listen');
    await listen.getByRole('button', { name: 'Live guide', exact: true }).click();
    await listen.getByPlaceholder('What are you trying to do?').waitFor();
    await checkPointer(listen);
    await settings.getByRole('checkbox', { name, checked: false }).check();
    await header.locator('.settings-button.passing').waitFor();
    await settings.getByRole('checkbox', { name, checked: true }).uncheck();
    await header.locator('.settings-button.passing').waitFor({ state: 'detached' });
    await listen.getByRole('button', { name: 'Close Listen' }).click();
    assert.deepEqual(states, [
        { visible: true, focused: false },
        { visible: false, focused: false },
        { visible: true, focused: false },
    ], 'Opening and restoring Ask in click-through mode must preserve editor focus');
}

async function check() {
    let { app, profile, errors, output } = await launch(process.argv.includes('--dev'));
    try {
        const header = await app.firstWindow({ timeout: 30000 });
        await header.getByRole('button', { name: 'Connect a model' }).waitFor({ timeout: 15000 });
        const state = await app.evaluate(({ app }) => ({
            profile: app.getPath('userData'),
            url: process.env.pickleglass_WEB_URL,
            version: app.getVersion(),
        }));
        assert.equal(fs.realpathSync(state.profile), fs.realpathSync(profile));
        assert.equal(state.version, require('../package.json').version);
        const config = await (await fetch(state.url + '/runtime-config.json')).json();
        assert.equal(config.WEB_URL, state.url);
        const web = await fetch(state.url + '/personalize');
        assert.equal(web.status, 200);
        assert.match(await web.text(), /Instructions/);
        const api = config.API_URL + '/api/presets';
        const request = async (method, id = '', title = 'Example') => {
            const response = await fetch(api + id, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: ['POST', 'PUT'].includes(method) ? JSON.stringify({ title, prompt: 'Test instruction' }) : undefined,
            });
            assert.ok(response.ok, method + ' ' + response.status);
            return response.json();
        };
        assert.ok((await request('GET')).some(p => p.id === 'live-answers'));
        const { id } = await request('POST');
        assert.ok(id);
        await request('PUT', '/' + id, 'Updated');
        assert.ok((await request('GET')).some(p => p.id === id && p.title === 'Updated'));
        await request('DELETE', '/' + id);
        assert.ok(!(await request('GET')).some(p => p.id === id));
        await header.getByRole('button', { name: 'Skip for now' }).waitFor();
        await header.getByRole('button', { name: 'Connect a model' }).click();
        await header.getByLabel('API key').fill('unsaved-example');
        const provider = header.getByRole('combobox', { name: 'Provider' });
        const options = header.getByRole('listbox', { name: 'Provider' });
        await provider.click();
        await options.waitFor();
        await checkPointer(header);
        assert.ok(await options.evaluate(list => list.matches(':popover-open') && list.getRootNode().host.localName === 'glass-select'));
        await header.keyboard.press('Escape');
        await options.waitFor({ state: 'hidden' });
        assert.equal(await header.getByLabel('API key').inputValue(), 'unsaved-example');
        await provider.click();
        await options.getByRole('option', { name: 'Ollama', exact: true }).click();
        assert.equal(await header.getByLabel('Ollama model').inputValue(), '');
        await provider.press('Enter');
        await options.waitFor();
        await header.keyboard.press('Home');
        await header.keyboard.press('Enter');
        await header.getByLabel('API key').fill('unsaved-example');
        await header.getByRole('button', { name: 'Skip for now' }).click();
        await header.getByRole('button', { name: 'Settings', expanded: true }).waitFor({ timeout: 15000 });
        const settingsOpen = await app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().some(win => win.isVisible() && win.webContents.getURL().includes('view=settings')));
        assert.ok(settingsOpen);
        assert.equal(await header.evaluate(() => window.api.apiKeyHeader.areProvidersConfigured()), false);
        const modelState = await header.evaluate(() => window.api.settingsView.getModelSettings());
        assert.deepEqual(modelState.data.connected, []);
        assert.deepEqual(modelState.data.selectedModels, { llm: null, stt: null });
        if (process.platform === 'win32') await checkAskClickThrough(app);
        await checkAsk(app, header);
        const tray = await app.evaluate(async ({ app, dialog, nativeImage }) => {
            const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
            const settings = req('./src/features/settings/traySettings');
            const fs = req('node:fs');
            const path = req('node:path');
            const original = dialog.showOpenDialog;
            const file = path.join(app.getPath('userData'), 'tray-fixture.png');
            try {
                const initial = settings.getSettings();
                settings.setName('My notes & questions');
                const name = settings.getSettings().name;
                dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
                const canceled = await settings.chooseIcon();
                const unchanged = settings.getSettings().iconDataUrl === initial.iconDataUrl;
                fs.writeFileSync(file, nativeImage.createFromPath(path.join(app.getAppPath(), 'src/ui/assets/logo.png')).toPNG());
                dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
                const chosen = await settings.chooseIcon();
                const saved = settings.getSettings();
                fs.unlinkSync(file);
                const retained = settings.getSettings().iconDataUrl === saved.iconDataUrl;
                const size = nativeImage.createFromDataURL(saved.iconDataUrl).getSize();
                if (process.platform === 'win32') {
                    const system = await settings.getSystemIcons();
                    if (!system.success || !system.icons.some(icon => icon.id === '2' && icon.label === 'Application')) {
                        throw new Error('Windows application icon did not load');
                    }
                    for (const id of ['3', '2']) {
                        const selected = await settings.setSystemIcon(id);
                        const current = settings.getSettings();
                        const icon = system.icons.find(item => item.id === id);
                        if (!selected.success || current.systemIconId !== id || current.name !== name || current.iconDataUrl !== icon?.iconDataUrl) {
                            throw new Error('Windows icon was not saved');
                        }
                    }
                }
                settings.reset();
                return { name, canceled: canceled.canceled, unchanged, chosen: chosen.success, retained, size,
                    reset: settings.getSettings().name === 'Glass' && !settings.getSettings().customIcon };
            } finally {
                dialog.showOpenDialog = original;
                settings.reset();
            }
        });
        assert.deepEqual(tray, { name: 'My notes & questions', canceled: true, unchanged: true, chosen: true,
            retained: true, size: { width: 64, height: 64 }, reset: true });
        assert.deepEqual(errors, []);
        if (process.platform === 'win32') {
            await app.evaluate(({ app, safeStorage }) => {
                const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
                req('node:fs').writeFileSync(req('node:path').join(app.getPath('userData'), 'storage-check.bin'), safeStorage.encryptString('package-check'));
            });
        }
        await close(app);
        ({ app, errors, output } = await launch(process.argv.includes('--dev'), profile));
        const restartedHeader = await app.firstWindow();
        await restartedHeader.getByRole('button', { name: 'Settings', expanded: false }).waitFor({ timeout: 15000 });
        assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(win => win.isVisible())), false);
        if (process.platform === 'win32') {
            const restored = await app.evaluate(({ app, safeStorage }) => {
                const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
                return safeStorage.decryptString(req('node:fs').readFileSync(req('node:path').join(app.getPath('userData'), 'storage-check.bin')));
            });
            assert.equal(restored, 'package-check');
        }
        assert.deepEqual(errors, []);
        console.log('Passed launch, setup, website, instructions and tray settings on', process.platform, process.arch);
    } catch (e) {
        console.error(errors, output.slice(-16).join('').slice(-2400));
        throw e;
    } finally {
        await close(app);
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    }
}

module.exports = { launch, close, panel };
if (require.main === module)
    check().catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
