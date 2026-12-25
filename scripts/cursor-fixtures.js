const style = `
    * { box-sizing:border-box }
    body { margin:20px; font:16px/1.4 "Segoe UI",sans-serif }
    main { width:490px }
    button, input, textarea { font:inherit; padding:6px; min-width:0 }
    .row, nav { display:flex; align-items:center; gap:10px; margin:12px 0 }
    nav > * { width:34px; height:34px; display:inline-flex; justify-content:center; align-items:center; border-radius:6px }
    .action, nav > *, [role=button], [role=tab], [role=radio], [role=checkbox], [role=switch] { cursor:pointer }
    .action { padding:8px 18px }
    button:disabled, [aria-disabled=true] { cursor:default }
    .grid { display:grid; grid-template-columns:repeat(3, 145px); gap:12px }
    .grid > * { height:48px; display:grid; place-items:center; background:#eee; border-radius:6px }
    p { margin:8px 0 }
    .split { display:grid; grid-template-columns:1fr 10px 1fr; height:128px; margin-bottom:22px }
    .stack { grid-template-columns:1fr; grid-template-rows:1fr 10px 1fr }
    .split > * { background:#eee }
    [role=separator] { background:#3862cc; cursor:col-resize; user-select:none }
    .stack > [role=separator] { cursor:row-resize }
    .feed { width:392px; height:210px; overflow-y:scroll; border:1px solid #ccc; scroll-behavior:auto }
    .feed > * { height:52px; padding:4px 8px; align-items:center; display:flex }
    .feed a { display:inline-block; padding:4px 12px }
    .strip { display:flex; width:392px; overflow-x:scroll; scroll-behavior:auto }
    .strip > * { flex:0 0 90px; height:58px; display:grid; place-items:center; margin-right:8px }
    #handle { cursor:grab; width:130px; height:52px; background:#ddd; user-select:none }
    #handle:active { cursor:grabbing }
    .swatches { display:grid; grid-template-columns:repeat(6,72px); gap:6px }
    .swatches > div { height:48px; background:#dde9f1; font-size:11px; text-align:center }
    .swatches > div::before { content:attr(id); pointer-events:none }
`;

const cursors = [
    'default', 'pointer', 'text', 'vertical-text', 'context-menu', 'help', 'progress', 'wait', 'crosshair', 'cell',
    'copy', 'alias', 'move', 'grab', 'grabbing', 'all-scroll', 'not-allowed', 'no-drop', 'zoom-in', 'zoom-out',
    'n-resize', 's-resize', 'w-resize', 'e-resize', 'ne-resize', 'nw-resize', 'se-resize', 'sw-resize',
    'ew-resize', 'ns-resize', 'nwse-resize', 'nesw-resize', 'col-resize', 'row-resize', 'none',
];

const fixtures = [
    ...require('./cursor-scenes'),
    {
        name: 'browser-defaults',
        count: 10,
        html: `<style>
            #sample > * { margin:5px; padding:6px; min-width:85px }
            #sample [role=button] { display:inline-block; cursor:default }
            #sample button { display:inline-flex; cursor:default }
            #sample .cursor-pointer { cursor:pointer }
            #sample .cursor-help { cursor:help }
            #sample .cursor-col-resize { cursor:col-resize }
            #sample .cursor-zoom-in { cursor:zoom-in }
            #sample .cursor-nw-resize { cursor:nw-resize }
            #sample .cursor-grab { cursor:grab }
        </style>
        <section id="sample">
            <div role="button" tabindex="0" data-point id="press">Print</div>
            <a role="button" tabindex="0" aria-pressed="false" data-point id="toggle">Sound</a>
            <button data-point id="plain-flex"><span>Run</span></button>
            <a href="#target" data-point id="destination">Destination</a>
            <div role="button" class="cursor-pointer" tabindex="0" data-point id="pointer-utility">Options</div>
            <div class="cursor-help" data-point id="help-utility">More</div>
            <div class="cursor-col-resize" data-point id="columns"></div>
            <div class="cursor-zoom-in" data-point id="zoom">Chart</div>
            <div class="cursor-nw-resize" data-point id="corner"></div>
            <div class="cursor-grab" data-point id="drag-utility"></div>
        </section>`,
    },
    {
        name: 'navigation',
        count: 52,
        html: `<article>
            <button class="action" id="open" data-sweep><span><strong>Open item</strong></span></button>
            <nav>${Array.from({ length: 10 }, (_, i) =>
                '<button class="number" id="page-' + (i + 1) + '" aria-pressed="' + (i === 0) + '" data-sweep><span>' + (i + 1) + '</span></button>').join('')}</nav>
            <p><span id="question" data-point>Choose the next example.</span></p>
            <div class="row"><label class="action" id="first" data-point><input type="radio" name="choice"><span>First choice</span></label>
            <label class="action" id="second" data-point><input type="radio" name="choice"><span>Second choice</span></label></div>
            <button class="action" id="next" data-sweep>Next item</button>
            <p><a id="link" data-point href="#help">Read the guide</a></p>
        </article>`,
    },
    {
        name: 'controls',
        count: 15,
        html: `<div class="grid">
            <button class="action" id="menu" aria-haspopup="menu" data-point>Menu</button>
            <button class="action" id="icon" data-point><svg width="20" height="20"><circle cx="10" cy="10" r="10"/></svg></button>
            <button class="action" id="off" disabled data-point><strong>Disabled</strong></button>
            <span id="tab" role="tab" tabindex="0" data-point><span>Files</span></span>
            <span id="inactive" role="tab" aria-disabled="true" data-point>Inactive</span>
            <div role="button" id="custom" tabindex="0" data-point><span>Expand</span></div>
            <div role="radio" aria-checked="true" id="radio" tabindex="0" data-point>Choice</div>
            <div role="checkbox" aria-checked="false" id="check" tabindex="0" data-point>Option</div>
            <input id="submit" class="action" type="submit" data-point value="Save">
            <a href="#card" id="detail" data-point><div><h3 style="margin:0">Details</h3></div></a>
            <div onclick="this.focus()" id="card" class="action" data-point><div><strong>Card</strong></div></div>
            <button id="native" data-point>Plain</button>
            <a href="#icon" id="link-icon" data-point><svg width="26" height="26"><rect width="25" height="25"/></svg></a>
            <button id="aria-off" class="action" aria-disabled="true" data-point>Unavailable</button>
            <div id="blank" data-point></div>
        </div>`,
    },
    {
        name: 'document',
        count: 10,
        html: `<h2><span id="title" data-point>Reading view</span></h2>
            <p><span id="sentence" data-point>Normal text</span> <strong id="strong" data-point>with emphasis.</strong></p>
            <p><a href="#more" id="inside" data-point><em>Read on</em></a></p>
            <p><span id="tail" data-point>End of line.</span> <span id="white" style="display:inline-block;width:90px;height:20px" data-point></span></p>
            <div class="row"><input id="input" type="text" value="Editing" data-point>
            <textarea id="textarea" data-point>Notes</textarea></div>
            <div contenteditable="true" id="editor" data-point>Write here</div>
            <p><code id="code" data-point>const value = 42</code></p>`,
    },
    {
        name: 'disclosure',
        count: 7,
        html: `<details open>
                <summary class="action" id="toggle" data-point><span id="caption" data-point>Show settings</span></summary>
                <p><span id="message" data-point>Look at the</span> <a href="#page" id="more" data-point>details</a>.</p>
                <div role="switch" aria-checked="true" tabindex="0" id="on" data-point>Enabled</div>
                <div role="switch" aria-checked="false" aria-disabled="true" id="locked" data-point>Locked</div>
            </details>
            <details><summary id="standard" data-point>More</summary></details>`,
    },
    {
        name: 'splitters',
        count: 31,
        html: `<div class="split"><div></div>
              <div id="vertical" role="separator" aria-orientation="vertical" aria-valuenow="50" tabindex="0" data-axis="x"></div><div></div></div>
            <div class="split stack"><div></div>
              <div id="horizontal" role="separator" aria-orientation="horizontal" aria-valuenow="50" tabindex="0" data-axis="y"></div><div></div></div>
            <div role="separator" id="rule" style="height:5px;cursor:default" data-point></div>
            <script>
                for (const handle of document.querySelectorAll('[data-axis]')) {
                    handle.onpointerdown = event => handle.setPointerCapture(event.pointerId);
                    handle.onpointermove = event => {
                        if (!handle.hasPointerCapture(event.pointerId)) return;
                        const box = handle.parentElement.getBoundingClientRect();
                        const vertical = handle.dataset.axis === 'x';
                        const ratio = vertical ? (event.clientX - box.x) / box.width : (event.clientY - box.y) / box.height;
                        const position = Math.round(ratio * 100);
                        handle.setAttribute('aria-valuenow', position);
                        const track = vertical ? 'gridTemplateColumns' : 'gridTemplateRows';
                        handle.parentElement.style[track] = position + 'fr 10px ' + (100 - position) + 'fr';
                    };
                }
            </script>`,
    },
    {
        name: 'scroll',
        html: `<div class="feed">${Array.from({ length: 16 }, (_, i) => {
            const id = 'id="line-' + i + '" data-point';
            const item = [
                '<a href="#item" ' + id + '>Open page</a>', '<span ' + id + '>A line of text</span>',
                '<button class="action" ' + id + '>Show item</button>', '<button disabled ' + id + '>Locked</button>',
            ][i % 4];
            return '<div>' + item + '</div>';
        }).join('')}</div>`,
    },
    {
        name: 'horizontal-scroll',
        html: `<div class="strip">${Array.from({ length: 12 }, (_, i) =>
            '<button class="action" id="slide-' + i + '" ' + (i % 3 === 1 ? 'disabled' : '') + ' data-point>Page ' + (i + 1) + '</button>'
        ).join('')}</div>`,
    },
    {
        name: 'drag',
        survey: true,
        html: '<div id="handle" data-point>Drag here</div>',
    },
    {
        name: 'css-controls',
        survey: true,
        count: 6,
        html: `<style>
            #exceptions { display:grid; gap:12px; grid-template-columns:repeat(2, 200px) }
            #exceptions > * { padding:9px; text-align:center }
            #exceptions :disabled { cursor:not-allowed }
            #exceptions a { cursor:default }
            #exceptions .cursor-move { cursor:zoom-in }
        </style>
        <div id="exceptions">
            <button disabled id="unavailable" data-point>Blocked</button>
            <a href="#help" id="ordinary" data-point><span>Link</span></a>
            <button class="cursor-move" id="override" data-point>Zoom</button>
            <input id="readonly" readonly data-point style="cursor:copy" value="Copy">
            <div id="custom-slider" role="slider" tabindex="0" aria-valuenow="5" data-point style="cursor:ew-resize">Range</div>
            <button id="modal" aria-haspopup="menu" data-point style="cursor:context-menu">Menu</button>
        </div>`,
    },
    {
        name: 'css-only',
        count: cursors.length,
        survey: true,
        html: `<div class="swatches">${cursors.map(shape =>
            '<div id="' + shape + '" style="cursor:' + shape + '" data-point></div>').join('')}</div>`,
    },
];

module.exports = fixtures.map(({ html, ...rest }) => ({
    ...rest, html: '<!doctype html><meta charset="utf-8"><title>Glass cursor test</title><style>' + style + '</style><main>' + html + '</main>',
}));
