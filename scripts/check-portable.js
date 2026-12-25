const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { fileURLToPath } = require('node:url');
const { chromium } = require('playwright-core');

function start(file, profile, temp, first) {
    const env = { ...process.env, TEMP: temp, TMP: temp };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.PORTKEY_API_KEY;
    const args = ['--user-data-dir=' + profile, '--disable-gpu'];
    if (first) args.push('--remote-debugging-port=0');
    const child = spawn(file, args, { env, windowsHide: true, stdio: 'ignore' });
    child.on('error', error => { child.failure = error; });
    return child;
}

async function until(description, check) {
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
        const value = check();
        if (value) return value;
        await delay(150);
    }
    throw new Error('Timed out waiting for ' + description);
}

function hash(file) {
    return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

async function check(file) {
    assert.equal(process.platform, 'win32');
    assert.ok(fs.existsSync(file), 'Build the portable EXE first');
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'glass-qa-portable-'));
    const profile = path.join(directory, 'profile');
    const temp = path.join(directory, 'unpack');
    fs.mkdirSync(temp);
    const first = start(file, profile, temp, true);
    let browser, header;
    try {
        const portFile = path.join(profile, 'DevToolsActivePort');
        const port = await until('isolated Glass profile', () => {
            if (first.failure) throw first.failure;
            assert.equal(first.exitCode, null, 'First launcher exited early');
            return fs.existsSync(portFile) && parseInt(fs.readFileSync(portFile, 'utf8'), 10);
        });
        browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
        header = await until('Glass header', () => browser.contexts()[0]?.pages()
            .find(page => page.url().includes('header.html')));
        await header.getByRole('button', { name: 'Skip for now' }).click({ timeout: 20000 });
        await header.getByRole('button', { name: 'Match cursor', pressed: false }).waitFor({ timeout: 15000 });
        const helper = path.join('resources', 'GlassPointer.exe');
        const pageFile = fileURLToPath(header.url());
        const runtime = pageFile.slice(0, pageFile.lastIndexOf(path.sep + 'resources' + path.sep));
        assert.ok(runtime.startsWith(temp + path.sep) && fs.existsSync(path.join(runtime, 'Glass.exe')));
        const files = fs.readdirSync(runtime, { recursive: true }).filter(name => fs.statSync(path.join(runtime, name)).isFile() && !name.endsWith('.log'));
        assert.ok(files.includes(helper));
        const digest = hash(path.join(runtime, helper));
        const settings = await until('settings window', () => browser.contexts()[0]?.pages()
            .find(page => page.url().includes('view=settings')));
        await settings.getByRole('button', { name: 'Controls', exact: true }).click({ timeout: 15000 });
        const showTray = settings.getByRole('checkbox', { name: 'Show tray icon' });
        assert.ok(await showTray.isChecked());
        await showTray.uncheck();
        await settings.waitForFunction(async () => !(await window.api.settingsView.getTraySettings()).showTrayIcon);
        for (const name of ['Background', 'Text', 'Buttons & fields', 'Icons']) {
            await settings.getByRole('slider', { name, exact: true }).press('End');
        }
        await settings.waitForFunction(async () => Object.values((await window.api.settingsView.getDisplay()).transparency).every(n => n === 100));
        await settings.getByRole('button', { name: 'Models', exact: true }).click();
        await settings.getByRole('button', { name: 'Close settings' }).click();
        await header.getByRole('button', { name: 'Settings', expanded: false }).waitFor();
        await header.evaluate(() => window.api.mainHeader.sendToggleAllWindowsVisibility());
        const second = start(file, profile, temp, false);
        await until('second launcher to exit', () => {
            if (second.failure) throw second.failure;
            return second.exitCode !== null;
        });
        assert.equal(second.exitCode, 0);
        assert.equal(first.exitCode, null, 'Second launch closed the original application');
        const missing = files.filter(name => !fs.existsSync(path.join(runtime, name)));
        assert.equal(missing.length, 0, 'Lost ' + missing.length + ' files on second launch. Cursor helper missing: ' + missing.includes(helper));
        assert.equal(hash(path.join(runtime, helper)), digest);
        await header.getByRole('button', { name: 'Settings', expanded: true }).waitFor({ timeout: 15000 });
        await settings.getByRole('button', { name: 'Controls', pressed: true }).waitFor();
        const reset = settings.getByRole('button', { name: 'Reset transparency' });
        assert.ok(await reset.evaluate(el => el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().bottom <= innerHeight));
        await reset.click();
        await header.waitForFunction(() => document.documentElement.style.getPropertyValue('--text-strength') === '100%');
        await showTray.check();
        await settings.waitForFunction(async () => (await window.api.settingsView.getTraySettings()).showTrayIcon);
        console.log('Recovered Controls on relaunch with no tray and 100% transparency');
        await header.getByRole('button', { name: 'Match cursor', pressed: false }).click({ timeout: 8000 });
        await header.getByRole('button', { name: 'Match cursor', pressed: true }).waitFor({ timeout: 8000 });
        console.log('Passed second portable launch with ' + files.length + ' files intact and Match cursor enabled');
    } finally {
        if (header && !header.isClosed()) await header.evaluate(() => window.api.settingsView.quitApplication()).catch(() => {});
        if (browser) await browser.close().catch(() => {});
        if (first.pid) await until('portable shutdown', () => first.exitCode !== null);
        fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
    }
}

const version = require('../package.json').version;
check(path.resolve(process.argv[2] || 'dist/Glass-' + version + '-Windows-x64-Portable.exe')).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
