const { _electron } = require('playwright-core');
const { launch, close, panel } = require('./check-package');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

async function editorWindow() {
    const { app, BrowserWindow } = require('electron');
    await app.whenReady();
    const editor = new BrowserWindow({ frame: false, show: false, skipTaskbar: true });
    const markup = `<!doctype html>
        <style>* { box-sizing:border-box; margin:0 }
        body > * { display:block; height:25vh; width:100%; padding:0; border:0; text-align:center; font:16px/25vh sans-serif }
        .examples { display:grid; grid-template-columns:repeat(4,1fr) }
        .examples > * { display:grid; place-items:center; line-height:1 }
        [role=button]:not([aria-disabled]) { cursor:pointer }</style>
        <textarea>Editor</textarea><a href="#sample">Example link</a>
        <div class="examples"><div>Background</div>
            <div role="button" tabindex="0" aria-label="Manage"><span><svg width="32" height="32"><rect width="32" height="32"/></svg></span></div>
            <button>Standard</button>
            <div role="button" aria-disabled="true">Disabled</div>
        </div><div contenteditable>Editable text</div>`;
    await editor.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(markup));
}

async function placeEditor(editor, window, bounds) {
    const source = await editor.evaluate(({ BrowserWindow }, rect) => {
        const w = BrowserWindow.getAllWindows()[0];
        w.setBounds(rect);
        w.showInactive();
        w.moveTop();
        return w.getMediaSourceId();
    }, bounds);
    await (await editor.firstWindow()).evaluate(() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
    await window.evaluate((w, id) => {
        w.showInactive();
        w.moveAbove(id);
    }, source);
}

async function waitForHidden(window) {
    return window.evaluate(w => {
        if (w.isDestroyed() || !w.isVisible()) return true;
        return new Promise(resolve => {
            const timer = setTimeout(() => resolve(false), 2000);
            w.once('hide', () => { clearTimeout(timer); resolve(true); });
        });
    });
}

async function checkEdges(page) {
    const [width, height] = await page.evaluate(() => [innerWidth, innerHeight]);
    const x = Math.floor(width / 2), y = Math.floor(height / 8);
    const points = [[0, y], [width - 1, y], [x, 0], [x, height - 1]];
    for (const [left, top] of points) {
        await page.mouse.move(left, top);
        await page.waitForTimeout(140);
        await page.waitForFunction(() => getComputedStyle(document.documentElement).cursor === 'text', null, { timeout: 2400 })
            .catch(async () => assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).cursor),
                'text', 'Cursor at ' + left + ', ' + top));
        const cursor = await page.evaluate(() => {
            window.dispatchEvent(new PointerEvent('pointerout', { pointerType: 'mouse', relatedTarget: null }));
            return getComputedStyle(document.documentElement).cursor;
        });
        assert.equal(cursor, 'text', 'Cursor after leaving at ' + left + ', ' + top);
    }
}

async function checkOverlayLevel(editor, overlay) {
    const bounds = await overlay.evaluate(w => w.getBounds());
    const other = await editor.browserWindow(await editor.firstWindow());
    await other.evaluate((w, rect) => {
        w.setBounds(rect);
        w.show();
        w.focus();
    }, bounds);
    try {
        assert.ok(await other.evaluate(w => w.isFocused()), 'The editor must have focus before testing the overlay');
        await overlay.evaluate(w => w.setAlwaysOnTop(false));
        for (let i = 0; i < 35; i++) {
            await new Promise(resolve => setTimeout(resolve, 100));
            if (await overlay.evaluate(w => w.isAlwaysOnTop())) break;
        }
        assert.ok(await overlay.evaluate(w => w.isVisible() && w.isAlwaysOnTop()), 'The visible overlay must restore its level');
        assert.ok(await other.evaluate(w => w.isFocused()), 'Restoring Glass must leave keyboard focus in the editor');
    } finally {
        await other.evaluate(w => w.hide());
    }
}

async function checkToolbar(app, editor, header) {
    const window = await app.browserWindow(header);
    const rect = await window.evaluate(w => w.getBounds());
    await placeEditor(editor, window, { x: rect.x - 30, y: rect.y - 6, width: rect.width + 60, height: 300 });
    const panel = header.locator('main-header');
    const samples = await panel.evaluate(el => {
        const root = el.shadowRoot;
        const buttons = Array.from(root.querySelectorAll('button'), button => button.getBoundingClientRect());
        const grip = root.querySelector('.grip').getBoundingClientRect();
        const strip = root.querySelector('.header').getBoundingClientRect();
        const mid = Math.floor(strip.height / 2);
        const points = [[grip.x + grip.width / 2, mid], [2, mid], [strip.right - 2, mid], [130, 2], [130, strip.bottom - 2]];
        buttons.forEach((rect, i) => {
            if (i) points.push([(buttons[i - 1].right + rect.left) / 2, mid]);
            points.push([rect.x + rect.width / 2, mid]);
        });
        return points.map(point => point.map(Math.floor));
    });
    for (const [x, y] of samples) {
        await header.mouse.move(x, y);
        await header.waitForFunction(() => getComputedStyle(document.body).cursor === 'text', null, { timeout: 3500 });
        const hit = await panel.evaluate((el, point) => {
            const style = getComputedStyle(el.shadowRoot.elementFromPoint(...point));
            return { cursor: style.cursor, region: getComputedStyle(el.shadowRoot.querySelector('.header')).webkitAppRegion };
        }, [x, y]);
        assert.deepEqual(hit, { cursor: 'text', region: 'no-drag' }, 'Cursor at ' + x + ', ' + y);
    }
}

async function checkResize(ask, editor, window, bounds) {
    const rect = { x: bounds.x + 54, y: bounds.y + 44, width: bounds.width - 108, height: bounds.height - 88 };
    const placed = await editor.evaluate(async ({ BrowserWindow }, rect) => {
        BrowserWindow.getAllWindows()[0].hide();
        const sample = new BrowserWindow({ ...rect, resizable: true, show: false, skipTaskbar: true });
        await sample.loadURL('data:text/html,<title>Resizable frame</title><body>Resize this window</body>');
        sample.showInactive();
        await sample.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
        sample.moveTop();
        return { id: sample.id, source: sample.getMediaSourceId(), ...sample.getBounds() };
    }, rect);
    await window.evaluate((w, id) => w.moveAbove(id), placed.source);
    await ask.evaluate(() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
    const left = placed.x - bounds.x + 2, right = placed.x - bounds.x + placed.width - 3;
    const top = placed.y - bounds.y + 2, bottom = placed.y - bounds.y + placed.height - 3;
    const midX = Math.floor((left + right) / 2), midY = Math.floor((top + bottom) / 2);
    const points = [
        [left, midY, 'ew-resize'], [midX, top, 'ns-resize'], [right, midY, 'ew-resize'], [midX, bottom, 'ns-resize'],
        [left, top, 'nwse-resize'], [right, top, 'nesw-resize'], [right, bottom, 'nwse-resize'], [left, bottom, 'nesw-resize'],
        [midX, midY, 'default'],
    ];
    try {
        for (const [x, y, cursor] of points) {
            await ask.mouse.move(x, y);
            await ask.waitForFunction(expected => getComputedStyle(document.body).cursor === expected, cursor, { timeout: 2400 })
                .catch(async () => assert.equal(await ask.evaluate(() => getComputedStyle(document.body).cursor), cursor, 'Resize at ' + x + ', ' + y));
        }
    } finally {
        await editor.evaluate(({ BrowserWindow }, id) => BrowserWindow.fromId(id)?.destroy(), placed.id);
        await placeEditor(editor, window, bounds);
    }
}

async function checkSidebar(ask, editor, window, bounds) {
    const page = await editor.firstWindow();
    const previous = await page.content();
    try {
        await page.setContent(`<!doctype html>
            <style>
                * { box-sizing:border-box; margin:0; padding:0 }
                nav { width:52px; padding:4px; background:#333; color:white }
                [role=tab], [role=button] { display:grid; place-items:center; position:relative; height:44px; margin-bottom:8px; cursor:pointer }
                [aria-disabled=true] { cursor:default }
                a::before { content:'+'; font-size:26px }
                .badge { position:absolute; right:2px; bottom:2px; padding:3px }
                .document { position:absolute; left:75px; top:20px; width:130px }
            </style>
            <nav aria-label="Tools"><ul role="tablist" aria-orientation="vertical">
                <li role="tab" aria-selected="true" tabindex="0"><a></a><span class="badge">3</span></li>
                <li role="tab" aria-label="Find" tabindex="-1"><span><svg width="26" height="26"><circle cx="13" cy="13" r="10"/></svg></span></li>
                <li role="tab" aria-disabled="true"><span>Off</span></li>
            </ul>
            <div role="button" aria-haspopup="menu" tabindex="0"><a></a></div>
            <div role="button" aria-haspopup="menu" aria-disabled="true"><span>Off</span></div></nav>
            <div role="tablist" class="document"><div role="tab" tabindex="0"><span>Open file</span></div></div>`);
        await placeEditor(editor, window, bounds);
        const targets = [
            [26, 26, 'pointer'], [39, 39, 'pointer'], [26, 51, 'default'],
            [26, 78, 'pointer'], [26, 130, 'default'], [26, 182, 'pointer'],
            [26, 234, 'default'], [68, 80, 'default'], [140, 42, 'pointer'],
        ];
        for (const [x, y, expected] of targets) {
            await ask.mouse.move(x, y);
            await ask.waitForFunction(value => getComputedStyle(document.body).cursor === value, expected, { timeout: 3000 })
                .catch(async () => assert.equal(await ask.evaluate(() => getComputedStyle(document.body).cursor),
                    expected, 'Sidebar at ' + x + ', ' + y));
        }
    } finally {
        await page.setContent(previous);
    }
}

async function checkWebContent(ask, document) {
    const markup = await document.content();
    try {
        await document.setContent(`<!doctype html>
            <style>
                body { margin:20px; font:16px/1.5 sans-serif }
                article { padding:16px }
                .action, nav > * { cursor:pointer; display:inline-flex; align-items:center; justify-content:center }
                .action { padding:8px 26px }
                nav { display:flex; gap:10px; margin:15px 0 }
                nav > * { box-sizing:border-box; width:32px; height:32px }
                button:disabled, [aria-disabled=true] { cursor:default }
                .card { padding:10px; cursor:pointer }
            </style>
            <article>
                <button class="action" id="start"><span><strong>Open</strong></span></button>
                <nav>
                    <button class="number" aria-pressed="true">1</button>
                    <button class="number"><span>2</span></button>
                    <a href="#page">3</a>
                    <span role="button" tabindex="0">4</span>
                    <button class="number"><em>5</em></button>
                </nav>
                <p><span id="copy">An ordinary sentence</span> <strong id="bold">in a paragraph.</strong></p>
                <button class="action" id="menu" aria-haspopup="menu"><span><svg width="20" height="20"><circle r="8" cx="10" cy="10"/></svg></span></button>
                <input type="submit" class="action" value="Continue">
                <button class="action" id="unavailable" disabled><strong>Disabled</strong></button>
                <button class="action" aria-disabled="true">Inactive</button>
                <button id="native">Plain</button>
                <div role="radio" class="action" aria-checked="true" tabindex="0">Option</div>
                <div class="card" onclick="this.focus()"><p><strong id="nested">Open details</strong></p></div>
            </article>`);
        await document.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const hover = async (selector, expected, offset) => {
            const box = await document.locator(selector).boundingBox();
            const x = box.x + (offset == null ? box.width / 2 : offset < 0 ? box.width + offset : offset);
            await ask.mouse.move(Math.floor(x), Math.floor(box.y + box.height / 2));
            await ask.waitForTimeout(120);
            await ask.waitForFunction(shape => getComputedStyle(document.body).cursor === shape, expected, { timeout: 2400 })
                .catch(async () => assert.equal(await ask.evaluate(() => getComputedStyle(document.body).cursor),
                    expected, selector + ' at ' + x));
        };
        await hover('#start', 'pointer');
        await hover('#start', 'pointer', 3);
        await hover('#start', 'pointer', -3);
        await hover('#start', 'default', 200);
        for (let index = 1; index <= 5; index++) {
            const selector = 'nav > :nth-child(' + index + ')';
            await hover(selector, 'pointer');
            await hover(selector, 'default', 37);
        }
        await hover('#copy', 'text');
        await hover('#bold', 'text');
        await hover('article > p', 'default', -8);
        for (const selector of ['#menu', 'input', '[role=radio]', '#nested']) await hover(selector, 'pointer');
        for (const selector of ['#unavailable', '[aria-disabled]', '#native']) await hover(selector, 'default');
    } finally {
        await document.setContent(markup);
    }
}

async function checkLibrary(ask, document) {
    const markup = await document.content();
    const [width, height] = await ask.evaluate(() => [innerWidth, innerHeight]);
    const hover = async (x, y, expected) => {
        await ask.mouse.move(Math.floor(x), Math.floor(y));
        await ask.waitForFunction(cursor => getComputedStyle(document.body).cursor === cursor, expected, { timeout: 3000 })
            .catch(async () => assert.equal(await ask.evaluate(() => getComputedStyle(document.body).cursor), expected, 'Library at ' + x + ', ' + y));
    };
    try {
        await document.setContent(`<!doctype html>
            <style>* { box-sizing:border-box; margin:0 }
            #row { display:flex; align-items:center; gap:10px; height:48px; cursor:pointer }
            #row img { display:block; height:30px; width:30px }
            [role=grid] { position:absolute; top:10%; left:5%; width:40% }
            [role=separator] { position:absolute; background:#ccc }
            #v { left:50%; top:5%; width:10px; height:85%; cursor:col-resize }
            #h { left:55%; top:50%; width:40%; height:10px; cursor:row-resize }
            #plain { left:55%; top:70%; width:40%; height:10px }
            table { position:absolute; left:5%; top:70% } td { width:160px; height:32px }
            </style>
            <div role="grid"><div role="row"><div role="gridcell" onclick="this.focus()"><div><div id="row">
                <div><img alt="Game" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='30'/%3E"></div>
                <span>Game title</span>
            </div></div></div></div></div>
            <div id="v" role="separator" aria-orientation="vertical" aria-valuenow="50" tabindex="0"></div>
            <div id="h" role="separator" aria-orientation="horizontal" aria-valuenow="50" tabindex="0"></div>
            <div id="plain" role="separator"></div>
            <table><tr><td>Plain table cell</td></tr></table>`);
        const row = await document.locator('#row').boundingBox();
        await hover(row.x + 14, row.y + 20, 'pointer');
        await hover(width * .48, row.y + 20, 'default');
        await hover(row.x + 50, row.y + 20, 'pointer');
        await hover(width * .5 + 5, height * .35, 'ew-resize');
        await hover(width * .7, height * .5 + 5, 'ns-resize');
        await hover(width * .7, height * .7 + 5, 'default');
        await hover(row.x + row.width - 12, row.y + 20, 'pointer');
        await hover(width * .1, height * .7 + 16, 'default');
        await document.setContent(`<!doctype html>
            <style>
                * { margin:0; box-sizing:border-box }
                main { height:100vh }
                header, .profile { display:flex; align-items:center; gap:20px; padding:8px }
                .action { cursor:pointer }
                [aria-disabled=true] { cursor:default }
                svg, img { display:block; width:24px; height:24px }
            </style>
            <main onclick="this.focus()"><header>
                <div class="action profile" onclick="this.focus()">
                    <img alt="Account" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'/%3E">
                    <div id="user">Profile</div>
                </div>
                <div id="decoration"><svg><circle cx="12" cy="12" r="8"/></svg></div>
                <div class="action" onclick="this.focus()"><div><div><div>
                    <svg id="icon"><circle cx="12" cy="12" r="8"/></svg>
                </div></div></div></div>
                <div aria-disabled="true" onclick="this.focus()"><span>Off</span></div>
            </header></main>`);
        for (const [selector, expected] of [['img', 'pointer'], ['#decoration', 'default'], ['#user', 'pointer'],
            ['[aria-disabled]', 'default'], ['#icon', 'pointer']]) {
            const box = await document.locator(selector).boundingBox();
            await hover(box.x + box.width / 2, box.y + box.height / 2, expected);
        }
        await hover(width - 25, 28, 'default');
        await document.setContent(`<!doctype html>
            <style>
                * { box-sizing:border-box; margin:0 }
                main { display:flex; width:100vw; height:100vh; gap:1px }
                section { flex:none; position:relative }
                article { flex:1; position:relative }
                article::before { content:""; position:absolute; inset:0 auto 0 0; width:2px; cursor:col-resize }
                .stack { flex-direction:column }
                .stack article::before { inset:0 0 auto 0; width:auto; height:2px; cursor:row-resize }
            </style>
            <main role="group" aria-label="Workspace"><section role="group" aria-label="Tools"></section>
                <article role="group" aria-label="Document"></article></main>`);
        for (const stacked of [false, true]) {
            for (const ratio of [32, 63]) {
                await document.evaluate(({ stacked, ratio }) => {
                    document.querySelector('main').classList.toggle('stack', stacked);
                    document.querySelector('section').style.flexBasis = ratio + '%';
                    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))));
                }, { stacked, ratio });
                const pane = await document.locator('article').boundingBox();
                const position = delta => stacked
                    ? [Math.floor(width / 2), Math.floor(pane.y + delta)]
                    : [Math.floor(pane.x + delta), Math.floor(height / 2)];
                const expected = stacked ? 'ns-resize' : 'ew-resize';
                await hover(...position(-12), 'default');
                const sweep = [];
                for (let delta = -4; delta <= 4; delta++) {
                    await ask.mouse.move(...position(delta));
                    await ask.waitForTimeout(120);
                    sweep.push(await ask.evaluate(() => getComputedStyle(document.body).cursor));
                }
                assert.ok(sweep.includes(expected), expected + ' at ' + ratio + '%: ' + sweep.join(', '));
                assert.ok(sweep.every(value => value === 'default' || value === expected));
                await hover(...position(12), 'default');
            }
        }
        await document.setContent(`<!doctype html>
            <style>
                * { margin:0; box-sizing:border-box }
                main, section { position:absolute; inset:0 }
                main { display:flex }
                main > div:first-child { flex:0 0 42% }
                main > div:last-child { flex:1 }
                section > div { position:absolute; top:0; left:42%; width:6px; height:100%; cursor:col-resize }
                .stack main { flex-direction:column }
                .stack section > div { left:0; top:42%; width:100%; height:6px; cursor:row-resize }
                #decoration { top:70%; left:68%; width:6px; height:14%; cursor:default }
            </style>
            <main role="group" aria-label="Panes">
                <div role="group" aria-label="Document"></div><div role="group" aria-label="Preview"></div>
            </main>
            <section role="group" aria-label="Layout">
                <div role="group" aria-label="Resize" id="handle"></div>
                <div role="group" aria-label="Decoration" id="decoration"></div>
            </section>`);
        for (const vertical of [true, false]) {
            await document.evaluate(value => {
                document.body.classList.toggle('stack', !value);
                return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))));
            }, vertical);
            const handle = await document.locator('#handle').boundingBox();
            const x = vertical ? handle.x + 2 : width / 2;
            const y = vertical ? height / 2 : handle.y + 2;
            for (const offset of [-16, 16]) {
                await hover(x + (vertical ? offset : 0), y + (vertical ? 0 : offset), 'default');
                await hover(x, y, vertical ? 'ew-resize' : 'ns-resize');
            }
            await hover(width * .68 + 2, height * .77, 'default');
        }
    } finally {
        await document.setContent(markup);
    }
}

async function check() {
    if (process.platform !== 'win32') throw new Error('This check needs a Windows desktop');
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'glass-qa-editor-'));
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    let editor, run;
    try {
        editor = await _electron.launch({
            executablePath: require('electron'), args: [__filename, '--user-data-dir=' + profile, '--disable-gpu'], env,
        });
        const document = await editor.firstWindow();
        await document.locator('textarea').waitFor({ state: 'attached' });
        run = await launch(process.argv.includes('--dev'));
        const { app } = run;
        const header = await app.firstWindow();
        await header.getByRole('button', { name: 'Skip for now' }).click({ timeout: 18000 });
        const settings = await panel(app, 'settings');
        await header.getByRole('button', { name: 'Match cursor', pressed: false }).click();
        await settings.getByRole('checkbox', { name: 'Match the cursor to the app below', checked: true }).waitFor();
        const settingsWindow = await app.browserWindow(settings);
        await checkOverlayLevel(editor, settingsWindow);
        await settings.getByRole('button', { name: 'Close settings' }).click();
        assert.ok(await waitForHidden(settingsWindow), 'Settings must close before positioning the editor');
        await checkOverlayLevel(editor, await app.browserWindow(header));
        await checkToolbar(app, editor, header);
        await checkEdges(header);
        const nativeEdgeReady = await app.evaluate(({ app }) => {
            const modules = typeof require === 'function' ? require('node:module') : process.getBuiltinModule('module');
            const root = app.getAppPath();
            const cached = modules.createRequire(root + '/package.json').cache;
            return Object.keys(cached).some(file => file.startsWith(root) && /[\\/]koffi\.node$/.test(file));
        });
        assert.ok(nativeEdgeReady, 'Windows edge refresh should load its native module from the app');
        await header.locator('.ask-action').click();
        const ask = await panel(app, 'ask');
        await ask.getByLabel('Question', { exact: true }).waitFor();
        await ask.locator('ask-view').evaluate(view => {
            view.currentResponse = 'A selectable answer in Glass.\n\n'.repeat(30);
            view.showTextInput = true;
        });
        await ask.waitForFunction(() => innerHeight > 320);
        await ask.evaluate(() => Promise.all(document.getAnimations({ subtree: true })
            .filter(a => a.effect.getTiming().iterations === 1).map(a => a.finished.catch(() => {}))));
        const window = await app.browserWindow(ask);
        await checkOverlayLevel(editor, window);
        const bounds = await window.evaluate(w => w.getBounds());
        await placeEditor(editor, window, bounds);
        const [width, height] = await ask.evaluate(() => [innerWidth, innerHeight]);
        await checkSidebar(ask, editor, window, bounds);
        await checkWebContent(ask, document);
        await checkLibrary(ask, document);
        await checkResize(ask, editor, window, bounds);
        await placeEditor(editor, window, {
            x: bounds.x - 24, y: bounds.y - 24, width: bounds.width + 48, height: bounds.height + 48,
        });
        await checkEdges(ask);
        const over = async (row, cursor, fraction = 0.5) => {
            await ask.mouse.move(Math.floor(width * fraction), Math.floor(height * (row + 0.5) / 4));
            await ask.waitForFunction(expected => getComputedStyle(document.body).cursor === expected, cursor, { timeout: 3000 });
        };
        await over(0, 'text');
        await over(1, 'pointer');
        await over(2, 'default', 1 / 8);
        await over(2, 'pointer', 3 / 8);
        await over(2, 'default', 5 / 8);
        await over(2, 'pointer', 3 / 8);
        await over(2, 'default', 7 / 8);
        await over(3, 'text');
        await over(1, 'pointer');
        const paragraph = ask.locator('.response-container p').nth(12);
        await paragraph.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await paragraph.hover({ position: { x: 2, y: 6 } });
        const p = await paragraph.boundingBox();
        await ask.mouse.move(p.x + 2, p.y + 6);
        await ask.mouse.down();
        await ask.mouse.move(p.x + 124, p.y + 6, { steps: 10 });
        await ask.waitForFunction(() => getSelection().toString().includes('selectable'), null, { timeout: 2000 });
        await ask.mouse.up();
        assert.match(await ask.evaluate(() => getSelection().toString()), /selectable/);
        const button = ask.getByRole('button', { name: 'Close answer' });
        await button.hover();
        await ask.waitForFunction(() => getComputedStyle(document.body).cursor === 'text', null, { timeout: 3000 });
        assert.equal(await button.evaluate(el => getComputedStyle(el).cursor), 'text');
        await button.click();
        const hidden = await waitForHidden(window);
        assert.ok(hidden, 'The close button must hide Ask without forwarding the click');
        assert.equal(await document.locator('textarea').inputValue(), 'Editor');
        assert.equal(await header.evaluate(async () => (await window.api.clickThrough.get()).enabled), false);
        assert.deepEqual(run.errors, []);
        console.log('Passed overlay recovery with editor focus, web buttons, pagination, paragraph text, nested profile controls, sidebar tabs, badges, menu buttons, toolbar grip, gaps, edge transitions in the toolbar and Ask, floating splitters, resize cursors, library rows, movable dividers in both directions, nested icon, regular and disabled buttons, selection and click');
    } finally {
        if (editor) await editor.close();
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 4 });
        if (run) {
            await close(run.app);
            fs.rmSync(run.profile, { recursive: true, force: true, maxRetries: 4 });
        }
    }
}

(process.versions.electron ? editorWindow() : check()).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
