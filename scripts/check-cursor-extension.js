const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright-core');

async function checkExtension() {
    const source = path.resolve(__dirname, '../browser-extension');
    const manifest = JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'));
    assert.equal(manifest.version, require('../package.json').version);
    assert.deepEqual(manifest.permissions, ['activeTab', 'scripting']);
    assert.equal(manifest.host_permissions, undefined);
    assert.equal(manifest.content_scripts, undefined);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'glass-cursor-'));
    const extension = path.join(dir, 'extension');
    let context;
    try {
        fs.cpSync(source, extension, { recursive: true });
        manifest.host_permissions = ['http://127.0.0.1/*'];
        fs.writeFileSync(path.join(extension, 'manifest.json'), JSON.stringify(manifest));
        context = await chromium.launchPersistentContext(path.join(dir, 'profile'), {
            channel: 'chromium', headless: true,
            args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
        });
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 10000 });
        assert.ok(worker.url().endsWith('/worker.js'));
        const page = context.pages()[0];
        page.setDefaultTimeout(5000);
        const url = 'http://127.0.0.1/cursor-test';
        await context.route(url, route => route.fulfill({
            contentType: 'text/html',
            body: `<!doctype html><style>
                .card {cursor:help} .card:active {cursor:grabbing}
                #box {cursor:zoom-in} #box.expanded {cursor:zoom-out}
                #off {cursor:none}
                #custom {cursor:url("data:image/gif;base64,AAAA"),pointer}
            </style>
            <button class="card  ready" id="card">Info</button><div id="box">Image</div>
            <div id="off">No cursor</div><div id="custom">Custom</div>`,
        }));
        await page.goto(url);
        const toggle = () => worker.evaluate(async () => {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            await toggleCursor(tab);
            return chrome.action.getBadgeText({ tabId: tab.id });
        });
        const match = (id, value) => page.locator('#' + id + '.glass-cursor-v1-' + value).waitFor();
        const clean = async () => assert.equal(await page.locator('[class*="glass-cursor-v1-"]').count(), 0);
        await clean();
        assert.equal(await toggle(), 'ON');
        await match('card', 'help');
        await match('box', 'zoom-in');
        assert.equal(await page.locator('#off,#custom').evaluateAll(nodes => nodes.some(el => el.hasAttribute('class'))), false);
        await page.locator('#card').hover();
        await page.mouse.down();
        try {
            await match('card', 'grabbing');
        } finally {
            await page.mouse.up();
        }
        await match('card', 'help');
        await page.locator('#box').evaluate(el => el.classList.add('expanded'));
        await match('box', 'zoom-out');
        await page.evaluate(() => {
            const el = document.createElement('div');
            el.id = 'new';
            el.textContent = 'New';
            el.style.cursor = 'ne-resize';
            document.body.append(el);
        });
        await match('new', 'ne-resize');
        await page.locator('#new').evaluate(el => { el.style.cursor = 'auto'; });
        await page.waitForFunction(() => !document.getElementById('new').hasAttribute('class'));
        assert.equal(await toggle(), '');
        await clean();
        assert.equal(await page.locator('#card').getAttribute('class'), 'card  ready');
        assert.equal(await page.locator('#box').getAttribute('class'), 'expanded');
        assert.equal(await toggle(), 'ON');
        await match('card', 'help');
        await page.reload();
        await clean();
        assert.equal(await worker.evaluate(async () => {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            return chrome.action.getBadgeText({ tabId: tab.id });
        }), '');
        assert.equal(await toggle(), 'ON');
        await match('box', 'zoom-in');
        assert.equal(await toggle(), '');
        await clean();
        console.log('Passed Chromium extension activation, dynamic styles, insertion, cleanup and reload');
    } finally {
        await context?.close();
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
}

checkExtension().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
