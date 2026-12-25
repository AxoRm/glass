const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { launch, close, panel } = require('./check-package');
const fixtures = require('./cursor-fixtures');

const args = process.argv.slice(2);
const cssScript = args.includes('--css') ? fs.readFileSync(path.join(__dirname, '../browser-extension/cursor.js'), 'utf8') : null;
const selected = args.filter(arg => arg.startsWith('--browser=')).map(arg => arg.slice(10));
const channels = selected.length ? selected : ['msedge', 'chrome'];
const requested = new Set(args.filter(arg => arg.startsWith('--scene=')).map(arg => arg.slice(8)));
const scenes = fixtures.filter(fixture => !requested.size || requested.has(fixture.name));
const repeats = Number(args.find(arg => arg.startsWith('--repeat='))?.slice(9) ?? 1);
const reportDir = path.resolve('output', 'cursor-check', 'browsers');
const publicPages = [
    ['buttons', 'https://www.w3.org/WAI/ARIA/apg/patterns/button/examples/button/', '[role=button]'],
    ['slider', 'https://www.w3.org/WAI/ARIA/apg/patterns/slider/examples/slider-color-viewer/', '[role=slider]'],
    ['reference', 'https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/cursor', 'main a[href]'],
];

function normalize(cursor) {
    switch (cursor) {
        case 'row-resize': case 'n-resize': case 's-resize': return 'ns-resize';
        case 'col-resize': case 'e-resize': case 'w-resize': return 'ew-resize';
        case 'ne-resize': case 'sw-resize': return 'nesw-resize';
        case 'se-resize': case 'nw-resize': return 'nwse-resize';
        case 'all-scroll': return 'move';
        default: return cursor;
    }
}

async function startOverlay(app) {
    const header = await app.firstWindow();
    await header.getByRole('button', { name: 'Skip for now' }).click({ timeout: 18000 });
    const settings = await panel(app, 'settings');
    await header.getByRole('button', { name: 'Match cursor', pressed: false }).click();
    await settings.getByRole('checkbox', { name: 'Match the cursor to the app below', checked: true }).waitFor();
    await settings.getByRole('button', { name: 'Close settings' }).click();
    await header.getByRole('button', { name: 'Settings', expanded: false }).waitFor();
    await header.locator('.ask-action').click();
    const ask = await panel(app, 'ask');
    await ask.getByLabel('Question', { exact: true }).waitFor();
    await ask.locator('ask-view').evaluate(async view => {
        await view.updateComplete;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        view.currentResponse = 'Selectable text in Glass.\n\n'.repeat(32);
        view.showTextInput = true;
    });
    await ask.waitForFunction(() => innerHeight > 320 && innerWidth > 400, null, { timeout: 12000 });
    await ask.evaluate(() => Promise.all(document.getAnimations({ subtree: true })
        .filter(a => a.effect.getTiming().iterations === 1).map(a => a.finished.catch(() => {}))));
    const win = await app.browserWindow(ask);
    const scale = await ask.evaluate(() => devicePixelRatio);
    const position = async (x, y) => {
        await win.evaluate((w, xy) => {
            w.setPosition(...xy);
            w.showInactive();
            w.moveTop();
        }, [Math.round(x), Math.round(y)]);
        await ask.waitForTimeout(100);
        return win.evaluate(w => w.getBounds());
    };
    return { ask, scale, position };
}

function fixturePoints() {
    const result = [];
    for (const el of document.querySelectorAll('[data-point],[data-sweep],[data-axis]')) {
        const { x, y, width, height } = el.getBoundingClientRect();
        if (!width || !height) continue;
        const feed = el.closest('.feed,.strip');
        if (feed) {
            const rect = feed.getBoundingClientRect();
            if (y < rect.top || y + height > rect.bottom || x < rect.left || x + width > rect.right) continue;
        }
        const add = (name, left, top) => result.push({ name: el.id + name, x: Math.floor(left), y: Math.floor(top) });
        const cx = x + width / 2, cy = y + height / 2;
        if (!el.contains(document.elementFromPoint(cx, cy))) continue;
        if (el.hasAttribute('data-axis')) {
            for (const dy of [0.2, 0.5, 0.8]) {
                for (const dx of [-12, -2, 0, 2, 12]) {
                    const vertical = el.dataset.axis === 'x';
                    add('@' + dy + '/' + dx, vertical ? cx + dx : x + width * dy, vertical ? y + height * dy : cy + dx);
                }
            }
        } else {
            add('', cx, cy);
            if (el.hasAttribute('data-sweep')) {
                add('/left', x + 4, cy);
                add('/right', x + width - 4, cy);
                add('/gap', x + width + 5, cy);
            }
        }
    }
    const feed = document.querySelector('.feed');
    if (feed) {
        const box = feed.getBoundingClientRect();
        result.push({ name: 'scrollbar', x: Math.floor(box.right - 6), y: Math.floor(box.top + 40) });
    }
    const strip = document.querySelector('.strip');
    if (strip) {
        const box = strip.getBoundingClientRect();
        result.push({ name: 'scrollbar', x: Math.floor(box.left + 56), y: Math.floor(box.bottom - 5) });
    }
    return result;
}

function readPageCursor(point) {
    const { x, y, screenX, screenY } = window.glassSample;
    if (Math.abs(x - point.x) >= 1 || Math.abs(y - point.y) >= 1) throw new Error('Stale pointer at ' + point.name);
    const element = document.elementFromPoint(x, y);
    if (!element) throw new Error('Outside the browser viewport: ' + point.name);
    const style = getComputedStyle(element);
    let cursor = style.cursor;
    if (cursor === 'auto') {
        const caret = document.caretPositionFromPoint(x, y);
        const node = caret?.offsetNode;
        let insideText = false;
        if (node?.nodeType === Node.TEXT_NODE && element.contains(node)) {
            const range = document.createRange();
            range.selectNodeContents(node);
            insideText = [...range.getClientRects()].some(r => x >= r.left && x < r.right && y >= r.top && y < r.bottom);
        }
        const selectable = style.userSelect !== 'none' && !element.closest('button,select');
        cursor = element.isContentEditable || element.matches('textarea,input:is([type=text],[type=search],[type=email])') ||
            (insideText && selectable) ? 'text' : 'default';
    }
    return { screenX, screenY, scale: devicePixelRatio, css: style.cursor, cursor };
}

async function scan(page, overlay, points, group, result, survey = false) {
    const { ask, scale, position } = overlay;
    await page.evaluate(() => {
        if (window.glassSample) return;
        window.addEventListener('pointermove', e => {
            window.glassSample = { x: e.clientX, y: e.clientY, screenX: e.screenX, screenY: e.screenY };
        }, true);
    });
    const targets = [];
    for (const point of points) {
        await page.mouse.move(point.x, point.y);
        const browser = await page.evaluate(readPageCursor, point);
        targets.push({ point, browser });
    }
    if (!survey) await page.mouse.move(2, 2);
    let bounds = overlay.bounds;
    for (const { point, browser } of targets) {
        const expected = normalize(browser.cursor);
        if (point.expected) assert.equal(expected, point.expected, 'Unexpected reference cursor: ' + group + ' ' + point.name);
        const x = browser.screenX * browser.scale / scale, y = browser.screenY * browser.scale / scale;
        if (!bounds || x < bounds.x + 2 || y < bounds.y + 2 ||
            x > bounds.x + bounds.width - 3 || y > bounds.y + bounds.height - 3) {
            bounds = await position(Math.max(0, x - 260), Math.max(0, y - 230));
            overlay.bounds = bounds;
        }
        const dx = x - bounds.x, dy = y - bounds.y;
        assert.ok(dx >= 0 && dy >= 0 && dx < bounds.width && dy < bounds.height, 'Outside Ask: ' + point.name);
        if (overlay.lastX === dx && overlay.lastY === dy) await ask.mouse.move(dx - 1, dy);
        await ask.mouse.move(dx, dy);
        overlay.lastX = dx;
        overlay.lastY = dy;
        await ask.waitForTimeout(100);
        const sample = () => ask.evaluate(([x, y]) => {
            let el = document.elementFromPoint(x, y);
            while (el?.shadowRoot) {
                const child = el.shadowRoot.elementFromPoint(x, y);
                if (!child || child === el) break;
                el = child;
            }
            if (!el) throw new Error('No Glass element under the pointer');
            return getComputedStyle(el).cursor;
        }, [dx, dy]);
        const first = await sample();
        let actual = first;
        if (first !== expected && (cssScript || group !== 'css-only')) {
            await ask.waitForTimeout(500);
            actual = await sample();
        }
        if (browser.css === 'none') assert.equal(actual, 'default', 'Glass must keep a visible pointer');
        const diagnostic = survey && (!cssScript || browser.css === 'none');
        result.push({ group, ...point, css: browser.css, expected, first, actual, survey: diagnostic });
    }
}

async function enableCss(page) {
    assert.equal(await page.evaluate(cssScript), true, 'Could not enable CSS cursor support');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
}

async function disableCss(page) {
    assert.equal(await page.evaluate(cssScript), false, 'Could not disable CSS cursor support');
    assert.equal(await page.locator('[class*="glass-cursor-v1-"]').count(), 0, 'Cursor markers remain after disabling');
}

async function loadFixture(page, fixture) {
    await page.setContent(fixture.html);
    await page.evaluate(() => { window.glassSample = null; });
    await page.evaluate(() => document.fonts.ready);
    await page.bringToFront();
    if (cssScript) await enableCss(page);
}

async function scrollPage(page, overlay, result, horizontal) {
    const list = page.locator(horizontal ? '.strip' : '.feed');
    const prop = horizontal ? 'scrollLeft' : 'scrollTop';
    const steps = horizontal ? [0, 98, 294, 392, -196, -588] : [0, 52, 156, 156, 260, -104, -208, -312];
    for (const [step, delta] of steps.entries()) {
        const before = await list.evaluate((el, prop) => el[prop], prop);
        if (delta) {
            await page.mouse.move(160, 45);
            await page.mouse.wheel(horizontal ? delta : 0, horizontal ? 0 : delta);
            await page.waitForFunction(([prop, before]) => document.querySelector('.feed,.strip')[prop] !== before,
                [prop, before], { timeout: 3000 });
            await page.waitForTimeout(200);
        }
        const after = await list.evaluate((el, prop) => el[prop], prop);
        if (delta) assert.equal(Math.sign(after - before), Math.sign(delta));
        const points = await page.evaluate(fixturePoints);
        assert.ok(points.length >= 4, 'Expected visible rows and a scrollbar');
        await scan(page, overlay, points, prop + '-' + step, result);
    }
}

async function dragSplitters(page, overlay, results) {
    for (const [id, dx, dy] of [['vertical', -82, 0], ['horizontal', 0, 24]]) {
        const handle = page.locator('#' + id);
        const before = await handle.boundingBox();
        const x = Math.floor(before.x + before.width / 2), y = Math.floor(before.y + before.height / 2);
        await page.mouse.move(x, y);
        await page.mouse.down();
        try {
            await page.mouse.move(x + dx, y + dy, { steps: 6 });
        } finally {
            await page.mouse.up();
        }
        const after = await handle.boundingBox();
        assert.ok(Math.abs((after.x - before.x) - dx) <= 5 && Math.abs((after.y - before.y) - dy) <= 5,
            'Splitter did not follow the drag: ' + id);
        const points = (await page.evaluate(fixturePoints)).filter(p => p.name.startsWith(id));
        await scan(page, overlay, [{ name: id + '/previous', x, y }, ...points], 'after-drag', results);
    }
}

async function dragCursor(page, overlay, results) {
    const [handle] = await page.evaluate(fixturePoints);
    await scan(page, overlay, [handle], 'drag', results, true);
    await page.mouse.down();
    try {
        await scan(page, overlay, [{ name: 'held', x: handle.x + 15, y: handle.y }], 'drag', results, true);
    } finally {
        await page.mouse.up();
    }
    await scan(page, overlay, [{ ...handle, name: 'released' }], 'drag', results, true);
}

async function surveyPublic(page, overlay, result) {
    for (const [name, url, target] of publicPages) {
        const response = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
        assert.ok(response?.ok(), 'Could not load ' + url);
        await page.evaluate(() => document.fonts.ready);
        await page.locator(target).first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await page.waitForTimeout(600);
        const points = await page.evaluate(target => {
            const samples = [];
            for (const selector of new Set([target, 'a[href]', 'button', 'h1', 'p', '[role=slider]', '[role=button]', 'input', 'summary'])) {
                let found = 0;
                for (const el of document.querySelectorAll(selector)) {
                    const rect = el.getBoundingClientRect();
                    const x = Math.floor(rect.left + rect.width / 2), y = Math.floor(rect.top + rect.height / 2);
                    if (rect.height < 6 || rect.width < 6 || x < 5 || y < 5 || !el.contains(document.elementFromPoint(x, y))) continue;
                    if (samples.some(p => p.x === x && p.y === y)) continue;
                    samples.push({ name: selector + '-' + ++found, x, y });
                    if (found === 3) break;
                }
            }
            return samples;
        }, target);
        assert.ok(points.some(p => p.name.startsWith(target + '-')), 'Missing ' + target + ' on ' + name);
        if (cssScript) await enableCss(page);
        await scan(page, overlay, points, name, result);
        if (cssScript) await disableCss(page);
    }
}

function writeReport(channel, version, results, error) {
    const strict = args.includes('--strict');
    const failures = results.filter(r => r.actual !== r.expected);
    const blocking = failures.filter(r => !r.survey || strict);
    const stats = rows => {
        const passed = rows.filter(r => r.expected === r.actual).length;
        const delayed = rows.filter(r => r.expected !== r.first && r.expected === r.actual).length;
        return { total: rows.length, passed, delayed };
    };
    const required = stats(results.filter(r => !r.survey));
    const survey = stats(results.filter(r => r.survey));
    const status = error ? 'incomplete' : blocking.length ? 'failed' : 'passed';
    const report = { channel, version, status, strict, css: Boolean(cssScript), repeats, scenes: scenes.map(f => f.name), required, survey, results };
    const lines = [
        '# ' + channel + ' ' + version + (cssScript ? ' with Glass Cursor script' : '') + ' — ' + status,
        '',
        'Required ' + required.passed + '/' + required.total + ' · Survey ' + survey.passed + '/' + survey.total,
        '',
        '| Page | Group | Matched | After retry |',
        '| --- | --- | --- | --- |',
    ];
    for (const group of new Set(results.map(r => r.group))) {
        const url = publicPages.find(([name]) => name === group)?.[1];
        const label = url ? '[' + group + '](' + url + ')' : group;
        for (const diagnostic of [false, true]) {
            const rows = results.filter(r => r.group === group && r.survey === diagnostic);
            if (!rows.length) continue;
            const { passed, total, delayed } = stats(rows);
            lines.push('| ' + [label, diagnostic ? 'Survey' : 'Required', passed + '/' + total, delayed].join(' | ') + ' |');
        }
    }
    if (failures.length) {
        lines.push('', '## Differences', '', '| Page | Target | CSS | Expected | Glass |', '| --- | --- | --- | --- | --- |');
        for (const r of failures) lines.push('| ' + [r.group, r.name, r.css, r.expected, r.actual].join(' | ') + ' |');
    }
    fs.mkdirSync(reportDir, { recursive: true });
    const subset = requested.size ? '-' + report.scenes.join('-') : '';
    const file = path.join(reportDir, channel + (cssScript ? '-css' : '') + subset + (repeats > 1 ? '-x' + repeats : ''));
    fs.writeFileSync(file + '.json', JSON.stringify(report, null, 2));
    fs.writeFileSync(file + '.md', lines.join('\n') + '\n');
    console.log(channel, version, status, lines[2], file + '.md');
    for (const r of blocking) console.error(r.group, r.name, 'expected', r.expected, 'received', r.actual);
    if (status !== 'passed') process.exitCode = 1;
}

async function runBrowser(channel) {
    const results = [];
    let browser, run, error;
    try {
        browser = await chromium.launch({ channel, headless: false, args: ['--window-position=20,25', '--window-size=980,690', '--disable-gpu', '--lang=en-US'] });
        const page = await browser.newPage({ viewport: null });
        run = await launch(args.includes('--dev'));
        const overlay = await startOverlay(run.app);
        for (let pass = 1; pass <= repeats; pass++) {
            for (const fixture of scenes) {
                const start = results.length;
                await exercise(page, overlay, fixture, results);
                if (cssScript) await disableCss(page);
                assert.ok(results.length > start, 'No measurements on ' + fixture.name);
                for (let i = start; i < results.length; i++) results[i].pass = pass;
                console.log(channel, pass + '/' + repeats, fixture.name, results.length - start, 'samples');
            }
        }
        if (args.includes('--public')) await surveyPublic(page, overlay, results);
        assert.deepEqual(run.errors, []);
    } catch (failure) {
        error = failure;
        throw failure;
    } finally {
        try {
            writeReport(channel, browser?.version() || 'unavailable', results, error);
        } finally {
            await browser?.close();
            if (run) {
                await close(run.app);
                fs.rmSync(run.profile, { recursive: true, force: true, maxRetries: 5 });
            }
        }
    }
}

async function exercise(page, overlay, fixture, results) {
    await loadFixture(page, fixture);
    const measure = (group, points, survey) => scan(page, overlay, points, group, results, survey);
    if (fixture.exercise) return fixture.exercise(page, measure);
    if (fixture.name === 'scroll' || fixture.name === 'horizontal-scroll') {
        return scrollPage(page, overlay, results, fixture.name === 'horizontal-scroll');
    }
    if (fixture.name === 'drag') return dragCursor(page, overlay, results);
    const points = await page.evaluate(fixturePoints);
    assert.equal(points.length, fixture.count, 'Unexpected number of visible targets on ' + fixture.name);
    await measure(fixture.name, points, fixture.survey);
    if (fixture.name === 'splitters') await dragSplitters(page, overlay, results);
    if (fixture.name === 'disclosure') {
        await page.locator('#toggle').click();
        await page.locator('#message').waitFor({ state: 'hidden' });
        const collapsed = await page.evaluate(fixturePoints);
        assert.deepEqual(collapsed.map(p => p.name), ['toggle', 'caption', 'standard']);
        await measure('collapsed', collapsed);
    }
}

async function main() {
    if (process.platform !== 'win32') throw new Error('These tests need a Windows desktop.');
    assert.ok(Number.isSafeInteger(repeats) && repeats > 0, 'Use --repeat= with a positive integer');
    for (const arg of args) {
        if (arg.startsWith('--scene=')) {
            assert.ok(scenes.some(f => f.name === arg.slice(8)), 'Unknown scene. Choose from ' + fixtures.map(f => f.name).join(', '));
            continue;
        }
        if (arg === '--repeat=' + repeats) continue;
        assert.ok(['--dev', '--public', '--css', '--strict', '--browser=msedge', '--browser=chrome'].includes(arg), 'Unknown option: ' + arg);
    }
    for (const channel of new Set(channels)) {
        try {
            await runBrowser(channel);
        } catch (error) {
            console.error(channel, error);
            process.exitCode = 1;
        }
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
