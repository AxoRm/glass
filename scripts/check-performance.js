const { launch, close, panel } = require('./check-package');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');

const out = path.resolve('output/performance');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const mode = (page, name) => page.getByRole('radio', { name, exact: true });
const dev = process.argv.includes('--dev');
fs.mkdirSync(out, { recursive: true });

async function eventually(check, reason) {
    for (let n = 0; n < 100; n++) {
        if (await check()) return;
        await wait(100);
    }
    throw new Error(reason);
}

async function snapshot(app, label) {
    const data = await app.evaluate(({ app, BrowserWindow }) => {
        const metrics = app.getAppMetrics();
        return {
            windows: BrowserWindow.getAllWindows().map(w => new URL(w.webContents.getURL() || 'about:blank').searchParams.get('view') || 'header').sort(),
            processes: metrics.length, pids: metrics.map(m => m.pid),
            privateMiB: Math.round(metrics.reduce((n, m) => n + (m.memory?.privateBytes || 0), 0) / 1024),
        };
    });
    for (const pid of data.pids) process.kill(pid, 0);
    console.log(label, JSON.stringify(data));
    return data;
}

async function run() {
    let { app, profile, errors, output } = await launch(dev);
    const shot = async (page, name) => page.screenshot({path: path.join(out, name + '.png')});
    try {
        let header = await app.firstWindow({ timeout: 30000 });
        await button(header, 'Skip for now').click();
        await header.getByRole('button', {name:'Settings', expanded:true}).waitFor();
        let settings = await panel(app, 'settings');
        const openSettings = async () => {
            await button(header, 'Settings').click();
            await header.getByRole('button', {name:'Settings', expanded:true}).waitFor();
            settings = await panel(app, 'settings');
            await settings.getByRole('heading', {name: 'Performance'}).waitFor();
        };
        const frame = async name => {
            await settings.locator('.performance').evaluate(el => el.scrollIntoView({block:'center'}));
            const rect = await settings.locator('main').evaluate(el => [el.clientWidth, el.scrollWidth]);
            assert.ok(rect[1] <= rect[0] + 1, JSON.stringify(rect));
            await shot(settings, name);
        };
        const confirmMode = async (name, value) => {
            await eventually(async () => await mode(settings, name).isChecked() && await mode(settings, name).isEnabled() &&
                await header.evaluate(async expected => (await window.api.settingsView.getProcessSettings()).mode === expected, value),
            name + ' did not stick');
        };
        const count = async value => eventually(async () => (await settings.locator('.count').innerText()) === value + ' processes',
            'Process count did not refresh to ' + value);
        await confirmMode('Balanced', 'balanced');
        const initial = await snapshot(app, 'balanced');
        assert.deepEqual(initial.windows, ['header','settings']);
        await frame('balanced');
        const rejected = await header.evaluate(() => window.api.settingsView.setResourceMode('invalid'));
        assert.equal(rejected.success, false);
        await confirmMode('Balanced', 'balanced');
        await settings.getByText('Fast switching', {exact:true}).click();
        await confirmMode('Fast switching', 'fast');
        for (const name of ['ask', 'listen', 'shortcut-settings']) await panel(app, name);
        const fast = await snapshot(app, 'fast');
        assert.deepEqual(fast.windows, ['ask', 'header', 'listen', 'settings', 'shortcut-settings']);
        await count(fast.processes);
        await frame('fast');
        await mode(settings,'Fast switching').focus();
        await settings.keyboard.press('ArrowUp');
        await confirmMode('Save memory', 'memory');
        await eventually(() => app.windows().length === 2, 'Empty panels stayed loaded');
        await wait(400);
        const memory = await snapshot(app, 'memory');
        assert.ok(memory.processes < fast.processes);
        await count(memory.processes);
        await frame('memory');
        await settings.locator('settings-view').evaluate(el => { el.style.fontSize = '26px'; el.style.width = '320px'; });
        await frame('large');
        await settings.locator('settings-view').evaluate(el => { el.style.fontSize = ''; el.style.width = ''; });
        await frame('memory-normal');
        const scroll = await settings.locator('main').evaluate(el => el.scrollTop);
        await button(settings, 'Close settings').click();
        await eventually(() => settings.isClosed(), 'Settings was not released');
        await wait(500);
        const idle = await snapshot(app, 'idle');
        assert.deepEqual(idle.windows, ['header']);
        await openSettings();
        await confirmMode('Save memory', 'memory');
        await eventually(async () => Math.abs((await settings.locator('main').evaluate(el => el.scrollTop)) - scroll) < 3,
            'Settings scroll position was not restored');
        await button(settings,'Edit shortcuts').click();
        const editor = await panel(app, 'shortcut-settings');
        await button(editor,'Cancel').click();
        await settings.getByLabel('App name', {exact:true}).fill('Unsaved example');
        await button(settings,'Close settings').click();
        await header.locator('.ask-action').click();
        let ask = await panel(app, 'ask');
        await ask.getByLabel('Question').fill('A draft that must stay');
        await header.locator('.ask-action').click();
        await eventually(() => editor.isClosed(), 'Closed shortcut editor was not released');
        await wait(700);
        assert.ok(!settings.isClosed() && !ask.isClosed());
        await header.locator('.ask-action').click();
        assert.equal(await ask.getByLabel('Question').inputValue(), 'A draft that must stay');
        await ask.getByLabel('Question').fill('');
        await header.locator('.ask-action').click();
        await openSettings();
        assert.equal(await settings.getByLabel('App name', {exact:true}).inputValue(), 'Unsaved example');
        await settings.getByLabel('App name', {exact:true}).fill('   ');
        await button(settings, 'Save name').click();
        await settings.getByText('Enter a name of 1–64 characters on one line.').waitFor();
        await settings.getByLabel('App name', {exact:true}).fill('Заметки & QA');
        await button(settings, 'Save name').click();
        await settings.getByText('App name saved.', {exact:true}).waitFor();
        await eventually(() => ask.isClosed(), 'Cleared Ask stayed loaded');
        if (process.platform === 'win32') {
            await settings.getByText('Windows icons', {exact:true}).click();
            const grid = settings.getByRole('group', {name:'Windows icons'});
            const selectedIcon = grid.getByRole('button', {pressed:true});
            await button(grid, 'Application').waitFor({ timeout: 20000 });
            const labels = await grid.getByRole('button').allInnerTexts();
            assert.equal(labels.length, 9);
            for (const name of [...labels.filter(label => label !== 'Application'), 'Application']) {
                await button(grid, name).click();
                await grid.getByRole('button', {name, pressed:true, disabled:false, exact:true}).waitFor();
                assert.equal(await selectedIcon.count(), 1);
                assert.equal(await selectedIcon.locator('img').getAttribute('src'),
                    await settings.getByAltText('App icon preview').getAttribute('src'));
                await shot(settings, 'icon-' + name);
            }
            await settings.locator('main').evaluate(el => { el.scrollTop = el.scrollHeight; });
            await shot(settings, 'icons');
            console.log('Selected and verified all nine Windows icons');
        }
        await button(settings,'Close settings').click();
        await header.locator('.ask-action').click();
        ask = await panel(app, 'ask');
        await ask.getByLabel('Question').waitFor();
        assert.ok(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every(w => w.getTitle() === 'Заметки & QA')));
        await header.locator('.ask-action').click();
        await wait(400);
        await header.locator('.ask-action').click();
        await wait(3400);
        assert.ok(!ask.isClosed());
        await ask.getByLabel('Question').fill('After a quick reopen');
        await header.locator('.hide').click();
        await wait(3400);
        assert.ok(!ask.isClosed());
        await header.evaluate(() => window.api.mainHeader.sendToggleAllWindowsVisibility());
        assert.equal(await ask.getByLabel('Question').inputValue(), 'After a quick reopen');
        assert.deepEqual(errors, []);
        await close(app);
        ({ app, errors, output } = await launch(dev, profile));
        header = await app.firstWindow({timeout:30000});
        await button(header,'Settings').waitFor();
        await wait(650);
        assert.deepEqual((await snapshot(app, 'restarted')).windows, ['header']);
        assert.equal(await header.evaluate(async () => (await window.api.settingsView.getProcessSettings()).mode), 'memory');
        await header.evaluate(() => window.api.mainHeader.sendToggleAllWindowsVisibility());
        await openSettings();
        await confirmMode('Save memory', 'memory');
        assert.equal(await settings.getByLabel('App name', {exact:true}).inputValue(), 'Заметки & QA');
        if (process.platform === 'win32') {
            await settings.getByText('Windows icons', {exact:true}).click();
            await settings.getByRole('button', {name:'Application', pressed:true}).waitFor({timeout:20000});
        }
        await button(settings, 'Reset').click();
        await settings.getByText('Default name and icon restored.').waitFor();
        assert.equal(await settings.getByLabel('App name', {exact:true}).inputValue(), 'Glass');
        assert.ok(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every(w => w.getTitle() === 'Glass')));
        assert.equal(await settings.locator('.icon-grid [aria-pressed=true]').count(), 0);
        await mode(settings,'Balanced').click({position:{x:2,y:7}});
        await confirmMode('Balanced', 'balanced');
        await button(settings,'Close settings').click();
        await wait(3500);
        assert.ok(!settings.isClosed());
        assert.deepEqual(errors, []);
        console.log('Passed performance modes, process counts, drafts, quick reopen, background and restart.');
    } catch (error) {
        console.error(errors, output.join('').split('\n').slice(-14).join('\n').slice(-1300));
        for (const page of app.windows()) await shot(page, 'failure-' + (new URL(page.url() || 'about:blank').searchParams.get('view') || 'header')).catch(() => {});
        throw error;
    } finally {
        if (app.process().exitCode === null) await close(app);
        fs.rmSync(profile, {recursive:true,force:true,maxRetries:5});
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
