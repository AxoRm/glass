const assert = require('node:assert/strict');

async function at(page, id, expected, offsets = [[0, 0]]) {
    const rect = await page.locator('#' + id).boundingBox();
    assert.ok(rect, 'Missing ' + id);
    return offsets.map(([dx, dy]) => ({
        name: id + (dx || dy ? '@' + dx + ',' + dy : ''),
        x: Math.floor(rect.x + rect.width / 2 + dx),
        y: Math.floor(rect.y + rect.height / 2 + dy), expected,
    }));
}

async function drag(page, id, dx, dy) {
    const [start] = await at(page, id);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    try {
        await page.mouse.move(start.x + dx, start.y + dy, { steps: 8 });
    } finally {
        await page.mouse.up();
    }
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const [end] = await at(page, id);
    assert.ok(Math.abs(end.x - start.x - dx) <= 2 && Math.abs(end.y - start.y - dy) <= 2, 'Drag failed: ' + id);
    return start;
}

const library = `
<style>
    main { background:#192536; color:white; user-select:none; position:relative }
    main button, [role^=menuitem], [role=tab], #account { cursor:pointer; color:white; background:#32455c; border:0 }
    main button:disabled, main [aria-disabled=true] { cursor:default; opacity:.5 }
    #bar, #actions, #bar > *, [role=tab] { display:flex; align-items:center; gap:9px }
    #bar { padding:9px; height:56px }
    #bar > *, #actions > * { padding:6px; height:36px }
    #account { margin-left:auto }
    #badge { background:#85384d; padding:2px }
    #client { display:grid; grid-template-columns:145px 10px 1fr; height:205px }
    #rail { background:#7abbd1; cursor:col-resize }
    [role=tab] { height:36px; margin:4px 0; padding:5px }
    [role=tab][aria-selected=true] { background:#286786 }
    #actions { padding:0 10px; height:44px }
    #play { background:#388435; flex:1 }
    #gear svg { pointer-events:none }
    [role=menu] { background:#263b50; border:3px solid #53677d; position:absolute; width:176px; padding:6px; z-index:1 }
    [role^=menuitem] { display:block; height:33px; width:100%; margin-bottom:5px; text-align:left; padding:4px }
    [role^=menuitem]:hover { background:#37638a }
    #primary { right:10px; top:99px }
    #secondary { right:188px; top:119px }
    #shelf { padding:18px }
    #shelf a { display:inline-block; padding:10px; color:white }
    #shelf a:hover { background:#366281 }
</style>
<div id="bar">
    <a id="brand" href="#home" aria-label="Home"><svg width="26" height="22"><path d="M0 11L13 0L26 11L13 22Z" fill="white"/></svg></a>
    <button class="section" id="store">Store</button>
    <button class="section" id="library" aria-pressed="true"><span>Library</span></button>
    <div id="account" role="button" tabindex="0"><span><svg width="20" height="20" id="avatar"><circle cx="10" cy="10" r="9" fill="#89cdef"/></svg></span>
        <span id="profile">Profile</span><span id="badge">3</span></div>
    <button id="options" class="icon" aria-label="Settings"><span><svg width="22" height="22"><rect width="22" height="22" fill="white"/></svg></span></button>
</div>
<div id="client">
    <div role="tablist" aria-label="Titles" aria-orientation="vertical">
        ${['Orbits', 'Snowfall', 'Rally', 'Locked', 'Dreams'].map((title, index) =>
            '<div id="game' + index + '" role="tab" tabindex="0" aria-selected="' + (index === 0) +
            '" aria-disabled="' + (index === 3) + '"><svg width="22" height="22"><rect width="22" height="22" fill="#d58a48"/></svg><span>' +
            title + '</span></div>').join('')}
    </div>
    <div id="rail" role="separator" aria-orientation="vertical" aria-valuenow="145" tabindex="0"></div>
    <div>
        <div id="actions">
            <button id="play" class="primary"><span><strong>Play</strong></span></button>
            <button id="arrow" class="icon" aria-label="Play options" aria-haspopup="menu">▾</button>
            <button id="gear" class="icon" aria-label="Manage" aria-expanded="false" aria-haspopup="menu">
                <span><span><svg width="24" height="24"><circle cx="12" cy="12" r="10" stroke="white" fill="none"/></svg></span></span>
            </button>
            <button id="favorite" class="icon" aria-pressed="false">☆</button>
            <button id="blocked" class="icon" disabled>Off</button>
        </div>
        <div id="shelf"><a href="#page" id="details"><strong>Store page</strong></a></div>
    </div>
</div>
<div id="primary" role="menu" hidden>
    <button id="launch" role="menuitem"><span>Open</span></button>
    <div id="manage" tabindex="0" role="menuitem" aria-haspopup="menu"><span>Manage</span></div>
    <div id="pinned" tabindex="0" role="menuitemcheckbox" aria-checked="true">Pinned</div>
    <div id="lockedItem" role="menuitem" aria-disabled="true">Unavailable</div>
</div>
<div id="secondary" role="menu" hidden>
    <div id="detailsItem" role="menuitem" tabindex="0"><strong>Details</strong></div>
    <div id="mode" role="menuitemradio" aria-checked="false" tabindex="0">Windowed</div>
</div>
<script>
    const byId = id => document.getElementById(id);
    const rail = byId('rail');
    rail.onpointerdown = e => rail.setPointerCapture(e.pointerId);
    rail.onpointermove = e => {
        if (!rail.hasPointerCapture(e.pointerId)) return;
        const client = byId('client');
        const width = Math.round(e.clientX - client.getBoundingClientRect().left - 5);
        client.style.gridTemplateColumns = width + 'px 10px 1fr';
        rail.setAttribute('aria-valuenow', width);
    };
    byId('gear').onclick = () => {
        byId('primary').hidden = false;
        byId('gear').setAttribute('aria-expanded', true);
    };
    byId('manage').onmouseenter = () => { byId('secondary').hidden = false; };
    document.onkeydown = e => {
        if (e.key !== 'Escape') return;
        byId('primary').hidden = byId('secondary').hidden = true;
        byId('gear').setAttribute('aria-expanded', false);
    };
    for (const tab of document.querySelectorAll('[role=tab]')) tab.onclick = () => {
        if (tab.ariaDisabled === 'true') return;
        for (const other of document.querySelectorAll('[role=tab]')) other.ariaSelected = String(tab === other);
    };
</script>`;

async function checkLibrary(page, measure) {
    const hover = async (ids, expected) => (await Promise.all(ids.map(id => at(page, id, expected)))).flat();
    await measure('library-toolbar', await hover(['brand', 'store', 'library', 'avatar', 'profile', 'badge', 'options', 'details'], 'pointer'));
    await measure('library-list', [...await hover(['game0', 'game1', 'game2', 'game4'], 'pointer'), ...await at(page, 'game3', 'default')]);
    await page.locator('#game2').click();
    assert.equal(await page.locator('#game2').getAttribute('aria-selected'), 'true');
    const sweep = async () => {
        const points = [];
        const [{ y }] = await at(page, 'play');
        for (const id of ['game0', 'rail', 'play', 'arrow', 'gear', 'favorite', 'blocked']) {
            const rect = await page.locator('#' + id).boundingBox();
            const expected = id === 'rail' ? 'ew-resize' : id === 'blocked' ? 'default' : 'pointer';
            for (const [part, x] of [['left', rect.x + 3], ['center', rect.x + rect.width / 2], ['right', rect.x + rect.width - 3]]) {
                points.push({ name: id + '/' + part, x: Math.floor(x), y, expected });
            }
            if (id !== 'game0') points.push({ name: id + '/gap', x: Math.floor(rect.x + rect.width) + 4, y, expected: 'default' });
        }
        return points;
    };
    const line = await sweep();
    await measure('library-forward', line);
    await measure('library-reverse', [...line].reverse());
    await page.locator('#gear').click();
    await page.locator('#manage').hover();
    await page.locator('#secondary').waitFor();
    await measure('nested-menu', [...await hover(['launch', 'manage', 'pinned', 'detailsItem', 'mode'], 'pointer'),
        ...await at(page, 'lockedItem', 'default')]);
    await page.keyboard.press('Escape');
    await page.locator('#secondary').waitFor({ state: 'hidden' });
    await measure('menu-closed', await at(page, 'details', 'pointer'));
    const old = await drag(page, 'rail', 35, 0);
    await measure('moved-rail', [{ ...old, name: 'previous', expected: 'pointer' }, ...await sweep()]);
}

const handles = {
    nw: 'nwse-resize', n: 'ns-resize', ne: 'nesw-resize', e: 'ew-resize',
    se: 'nwse-resize', s: 'ns-resize', sw: 'nesw-resize', w: 'ew-resize',
};

const dashboard = `
<style>
    main { background:#15191f; height:366px; position:relative; user-select:none }
    #panel { position:absolute; left:56px; top:54px; width:236px; height:150px; background:#252c35; box-shadow:0 0 0 1px #526379 }
    #move { position:absolute; top:21px; left:32px; width:140px; color:white; cursor:move; height:24px }
    #chart { position:absolute; left:24px; top:62px; width:182px; height:52px; pointer-events:none }
    [data-dir] { position:absolute; width:18px; height:18px; background:#61728b }
    [data-dir*=w] { left:0 }
    [data-dir*=e] { right:0 }
    [data-dir*=n] { top:0 }
    [data-dir*=s] { bottom:0 }
    [data-dir=n], [data-dir=s] { left:calc(50% - 9px) }
    [data-dir=w], [data-dir=e] { top:calc(50% - 9px) }
    #other { position:absolute; top:54px; right:22px; width:96px; height:150px; background:#252c35 }
    #decor, #disabled, #custom { width:20px; height:20px; background:#61728b; margin:15px }
    #custom { cursor:se-resize }
</style>
<div id="panel" role="group" aria-label="Chart">
    <div id="move" class="cursor-move" role="group" aria-label="Move panel">Requests</div>
    <svg id="chart" viewBox="0 0 180 52"><polyline points="0,43 20,28 44,30 70,16 110,38 134,12 180,6" fill="none" stroke="#88dda2"/></svg>
    ${Object.keys(handles).map((dir, index) => {
        const classes = index < 4 ? 'react-resizable-handle react-resizable-handle-' : 'ui-resizable-handle ui-resizable-';
        return '<span id="' + dir + '" data-dir="' + dir + '" class="' + classes + dir + '" style="cursor:' + dir + '-resize"></span>';
    }).join('')}
</div>
<div id="other">
    <div id="decor" class="panel-corner"></div>
    <div id="disabled" class="ui-resizable-handle ui-resizable-se" role="group" aria-disabled="true"></div>
    <div id="custom"></div>
</div>
<script>
    const panel = document.getElementById('panel');
    let gesture;
    panel.onpointerdown = e => {
        const dir = e.target.dataset.dir;
        if (!dir && e.target.id !== 'move') return;
        e.target.setPointerCapture(e.pointerId);
        gesture = { dir, x:e.clientX, y:e.clientY, left:panel.offsetLeft, top:panel.offsetTop, w:panel.offsetWidth, h:panel.offsetHeight };
    };
    panel.onpointermove = e => {
        if (!gesture || !e.target.hasPointerCapture(e.pointerId)) return;
        const {dir,x,y,left,top,w,h} = gesture;
        const dx = Math.round(e.clientX - x), dy = Math.round(e.clientY - y);
        if (!dir || dir.includes('w')) panel.style.left = left + dx + 'px';
        if (!dir || dir.includes('n')) panel.style.top = top + dy + 'px';
        if (dir) {
            panel.style.width = w + (dir.includes('w') ? -dx : dir.includes('e') ? dx : 0) + 'px';
            panel.style.height = h + (dir.includes('n') ? -dy : dir.includes('s') ? dy : 0) + 'px';
        }
    };
    panel.onlostpointercapture = () => { gesture = null; };
</script>`;

async function checkDashboard(page, measure) {
    const panel = page.locator('#panel');
    async function perimeter() {
        const points = [];
        for (const [dir, expected] of Object.entries(handles)) {
            const x = dir.includes('e') ? 1 : dir.includes('w') ? -1 : 0;
            const y = dir.includes('s') ? 1 : dir.includes('n') ? -1 : 0;
            points.push(...await at(page, dir, 'default', [[x * 14, y * 14]]));
            points.push(...await at(page, dir, expected, [[x * 5, y * 5], [0, 0], [-x * 5, -y * 5]]));
            points.push(...await at(page, dir, dir === 'n' ? 'move' : 'default', [[-x * 14, -y * 14]]));
        }
        return points;
    }
    await measure('dashboard', [...await perimeter(), ...await at(page, 'move', 'move'),
        ...await at(page, 'decor', 'default'), ...await at(page, 'disabled', 'default')]);
    await measure('dashboard-css-only', await at(page, 'custom', 'nwse-resize'), true);
    await drag(page, 'move', 28, 38);
    await measure('dashboard-moved', [...await at(page, 'move', 'move'), ...await perimeter()]);
    for (const [dir, expected] of Object.entries(handles)) {
        const dx = dir.includes('e') ? 18 : dir.includes('w') ? -18 : 0;
        const dy = dir.includes('s') ? 18 : dir.includes('n') ? -18 : 0;
        const before = await panel.boundingBox();
        await drag(page, dir, dx, dy);
        const after = await panel.boundingBox();
        const target = {
            x: before.x + Math.min(dx, 0), y: before.y + Math.min(dy, 0),
            width: before.width + Math.abs(dx), height: before.height + Math.abs(dy),
        };
        for (const key of Object.keys(target)) assert.ok(Math.abs(after[key] - target[key]) < 2, dir + ' changed ' + key);
        await measure('dashboard-resized', await at(page, dir, expected));
    }
    await measure('dashboard-expanded', await perimeter());
}

module.exports = [
    { name: 'library', html: library, exercise: checkLibrary },
    { name: 'dashboard', html: dashboard, exercise: checkDashboard },
];
