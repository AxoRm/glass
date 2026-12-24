const { _electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { close } = require('./check-package');

const root = path.resolve('output/appearance-qa');
fs.mkdirSync(root, { recursive: true });
fs.mkdirSync(path.join(root, 'tmp'), { recursive: true });
const profile = fs.mkdtempSync(path.join(root, 'profile-'));
const originalExe = path.resolve('dist/win-unpacked/Glass.exe');
let application;
const errors = [];

async function launch(exe, background = false) {
    const env = { ...process.env, NODE_ENV: 'production', TEMP: path.join(root, 'tmp'), TMP: path.join(root, 'tmp') };
    delete env.ELECTRON_RUN_AS_NODE;
    application = await _electron.launch({ executablePath: exe,
        args: ['--user-data-dir=' + profile, ...(background ? ['--background'] : [])], env, timeout: 60000 });
    application.on('window', page => page.on('pageerror', error => errors.push(error.message)));
    return application.firstWindow();
}

async function evaluateModule(relative, method, argument) {
    return application.evaluate(async ({ app }, { relative, method, argument }) => {
        const req = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
        return req(relative)[method](argument);
    }, { relative, method, argument });
}

async function run() {
    assert.equal(process.platform, 'win32');
    let header = await launch(originalExe);
    await header.getByRole('button', { name: 'Skip for now' }).click();
    const settings = await application.waitForEvent('window', {
        predicate: page => page.url().includes('view=settings'), timeout: 1000,
    }).catch(() => application.windows().find(page => page.url().includes('view=settings')));
    assert.ok(settings);
    await settings.getByRole('heading', { name: 'Icon', exact: true }).waitFor();
    await settings.getByLabel('App name', { exact: true }).fill('Folder');
    await settings.getByRole('button', { name: 'Save name', exact: true }).click();
    await settings.getByText('App name saved.', { exact: true }).waitFor();
    await settings.getByText('Windows icons', { exact: true }).click();
    const names = ['Application', 'Document', 'Folder', 'Search', 'Audio', 'Pictures', 'Computer', 'Network', 'Information'];
    for (const name of names) {
        const button = settings.getByRole('button', { name, exact: true });
        await button.click();
        await settings.getByRole('button', { name, exact: true, pressed: true }).waitFor();
        await settings.screenshot({ path: path.join(root, 'icon-' + name.toLowerCase() + '.png') });
    }
    await settings.getByRole('button', { name: 'Folder', exact: true }).click();
    await settings.getByRole('button', { name: 'Folder', exact: true, pressed: true }).waitFor();
    await settings.screenshot({ path: path.join(root, 'settings-icon.png') });
    const titles = await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(win => win.getTitle()));
    assert.ok(titles.length >= 2 && titles.every(title => title === 'Folder'), JSON.stringify(titles));
    await settings.getByRole('button', { name: 'Models', exact: true }).click();
    await settings.getByRole('button', { name: 'Controls', exact: true }).click();
    await settings.getByText('Windows icons', { exact: true }).click();
    assert.equal(await settings.getByRole('button', { name: 'Folder', exact: true }).getAttribute('aria-pressed'), 'true');
    const layout = await settings.locator('settings-view').evaluate(async el => {
        el.style.fontSize = '26px';
        await new Promise(resolve => requestAnimationFrame(resolve));
        const main = el.shadowRoot.querySelector('main');
        const width = main.clientWidth;
        return { width, scrollWidth: main.scrollWidth };
    });
    assert.ok(layout.scrollWidth <= layout.width + 1, JSON.stringify(layout));
    await settings.screenshot({ path: path.join(root, 'settings-large-text.png') });
    await settings.locator('settings-view').evaluate(el => { el.style.fontSize = ''; });
    await settings.getByLabel('App name', { exact: true }).focus();
    await settings.keyboard.press('Tab');
    assert.equal(await settings.getByRole('button', { name: 'Save name', exact: true }).evaluate(el => el.matches(':focus')), true);
    const appearance = await header.evaluate(() => window.api.settingsView.getTraySettings());
    const exe = await evaluateModule('./src/features/settings/windowsIdentity', 'prepare', appearance);
    assert.equal(path.basename(exe), 'Folder.exe');
    const { NtExecutable, NtExecutableResource, Resource } = require('resedit');
    const readResources = file => NtExecutableResource.from(NtExecutable.from(fs.readFileSync(file))).entries;
    const originalResources = readResources(originalExe);
    const preparedResources = readResources(exe);
    const integrity = entries => entries.filter(entry => entry.type === 'INTEGRITY').map(entry => Buffer.from(entry.bin).toString('utf8'));
    assert.deepEqual(integrity(preparedResources), integrity(originalResources));
    const version = Resource.VersionInfo.fromEntries(preparedResources)[0];
    for (const language of version.getAllLanguagesForStringValues()) {
        assert.equal(version.getStringValues(language).FileDescription, 'Folder');
        assert.equal(version.getStringValues(language).ProductName, 'Folder');
    }
    fs.writeFileSync(path.join(root, 'prepared.json'), JSON.stringify({ exe, profile }, null, 2));
    await close(application);
    application = null;
    header = await launch(exe, true);
    await header.getByRole('button', { name: 'Settings', expanded: false }).waitFor();
    const state = await application.evaluate(({ app, BrowserWindow }) => ({
        profile: app.getPath('userData'), executable: process.execPath,
        titles: BrowserWindow.getAllWindows().map(win => win.getTitle()),
        visible: BrowserWindow.getAllWindows().some(win => win.isVisible()),
    }));
    assert.equal(path.resolve(state.profile), profile);
    assert.equal(path.resolve(state.executable), exe);
    assert.equal(state.visible, false);
    assert.ok(state.titles.every(title => title === 'Folder'));
    const restored = await header.evaluate(() => window.api.settingsView.getTraySettings());
    assert.equal(restored.name, 'Folder');
    assert.equal(restored.systemIconId, '3');
    assert.equal(restored.windows.pending, false);
    assert.equal(restored.iconDataUrl, appearance.iconDataUrl);
    await application.evaluate(({ app }) => {
        const req = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
        return req('./src/features/shortcuts/shortcutsService').toggleAllWindowsVisibility(true);
    });
    const reopenedPromise = application.waitForEvent('window', {
        predicate: page => page.url().includes('view=settings'), timeout: 3000,
    }).catch(() => application.windows().find(page => page.url().includes('view=settings')));
    await header.getByRole('button', { name: 'Settings', exact: true }).click();
    const reopened = await reopenedPromise;
    assert.ok(reopened);
    await reopened.getByRole('button', { name: 'Controls', exact: true }).click();
    await reopened.getByRole('heading', { name: 'Icon', exact: true }).waitFor();
    await reopened.locator('#tray-heading').evaluate(el => el.scrollIntoView({ block: 'start' }));
    await reopened.screenshot({ path: path.join(root, 'settings-final.png') });
    assert.deepEqual(errors, []);
    if (process.argv.includes('--keep-open')) {
        await application.evaluate(({ app }) => {
            const req = process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json');
            req('./src/features/settings/traySettings').setName('Folder');
        });
        console.log('Verified appearance; left Folder running for native Task Manager inspection:', JSON.stringify({ exe, profile }));
        application = null;
    } else {
        await close(application);
        application = null;
        console.log('Passed Windows appearance, all system icons, layout, keyboard access, restart and profile persistence.');
    }
}

run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    if (application) await close(application);
});
