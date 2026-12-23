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

async function check() {
    const { app, profile, errors, output } = await launch(process.argv.includes('--dev'));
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
        await header.getByRole('button', { name: 'Connect a model' }).click();
        await header.getByLabel('API key').waitFor();
        assert.deepEqual(errors, []);
        console.log('Passed launch, setup, website, instruction lifecycle on', process.platform, process.arch);
    } catch (e) {
        console.error(errors, output.slice(-16).join('').slice(-2400));
        throw e;
    } finally {
        await app.close();
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    }
}

module.exports = { launch };
if (require.main === module)
    check().catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
