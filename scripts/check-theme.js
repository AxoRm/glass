const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch, close, panel } = require('./check-package');

const button = (page, name) => page.getByRole('button', { name, exact:true });
const slider = (page, name) => page.getByRole('slider', { name, exact:true });
const levelNames = ['Background', 'Text', 'Buttons & fields', 'Icons'];
const keys = ['background','text','controls','icons'];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const save = async (page, name) => {
    if (!process.argv.includes('--snapshots')) return;
    await delay(120);
    await page.screenshot({path:'output/playwright/theme/' + name + '.png', omitBackground:true});
};

async function colors(header) {
    return header.locator('main-header').evaluate(view => {
        const ctx = document.createElement('canvas').getContext('2d');
        function rgba(selector, property) {
            const node = view.shadowRoot.querySelector(selector);
            ctx.clearRect(0,0,1,1);
            ctx.fillStyle = getComputedStyle(node)[property];
            ctx.fillRect(0,0,1,1);
            return [...ctx.getImageData(0,0,1,1).data];
        }
        return [rgba('.header','backgroundColor'), rgba('.hide','color'), rgba('.ask-action','backgroundColor'), rgba('.listen-icon svg','color')];
    });
}

async function levels(header, amounts) {
    await header.waitForFunction(({ keys, amounts }) => keys.every((key, i) =>
        document.documentElement.style.getPropertyValue('--' + key + '-strength') === (100 - amounts[i]) + '%'), { keys, amounts });
    const rgba = await colors(header);
    for (const [i, color] of rgba.entries()) {
        const expected = (i === 0 ? 247 : 255) * (100 - amounts[i]) / 100;
        assert.ok(Math.abs(color[3] - expected) < 2, JSON.stringify({ i, color, expected }));
    }
    return rgba;
}

async function checkLayout(app, settings) {
    const win = await app.browserWindow(settings);
    for (const zoom of [1.25, 2, 1]) {
        await win.evaluate((w, factor) => w.webContents.setZoomFactor(factor), zoom);
        await delay(150);
        const metrics = await settings.locator('.appearance').evaluate(node => {
            const content = [...node.querySelectorAll('h2, label, button, output, .slider, .themes, .row, .sliders')];
            const overlaps = [...node.querySelectorAll('.slider')].some(item => {
                const [label, track, value] = [...item.children].map(c => c.getBoundingClientRect());
                return label.right > value.left + 1 || (label.bottom > track.top + 1 && (track.left < label.right - 1 || track.right > value.left + 1));
            });
            return { width:node.clientWidth, overflow:node.scrollWidth - node.clientWidth,
                clipped:content.filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.className || c.textContent), overlaps };
        });
        assert.ok(!metrics.clipped.length && metrics.overflow < 2 && !metrics.overlaps, JSON.stringify(metrics));
        for (const name of levelNames) {
            const input = slider(settings, name);
            await input.focus();
            await input.scrollIntoViewIfNeeded();
            assert.equal(await input.evaluate(el => {
                const r = el.getBoundingClientRect();
                return el.getRootNode().elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
            }), true, name + ' cannot be reached at zoom ' + zoom);
        }
        if (process.argv.includes('--snapshots')) {
            const bytes = await win.evaluate(async w => (await w.webContents.capturePage()).toPNG().toString('base64'));
            fs.writeFileSync('output/playwright/theme/appearance-' + zoom + '.png', Buffer.from(bytes, 'base64'));
        }
    }
    await win.dispose();
    await settings.locator('.appearance').evaluate(node => node.scrollIntoView({block:'start'}));
}

async function checkCursorStatus(header, settings) {
    const match = header.getByRole('button',{name:'Match cursor',exact:true});
    const snapshot = await settings.evaluate(() => window.api.settingsView.getDisplay());
    const set = async (key,value) => {
        assert.ok(await settings.evaluate(([key,value]) => window.api.settingsView.setDisplay(key,value), [key,value]));
    };
    try {
        for (const [theme,fill] of [['light','#ffffff'],['dark','#000000']]) {
            await set('theme',theme);
            await set('colors',{...snapshot.colors,[theme]:{field:fill,accent:fill}});
            for (const amount of [0,70,100]) {
                await set('transparency',{background:amount,text:amount,controls:amount,icons:amount});
                await header.waitForFunction(([theme,fill,strength]) => {
                    const el = document.documentElement;
                    return el.dataset.theme === theme && el.style.getPropertyValue('--custom-accent') === fill &&
                        el.style.getPropertyValue('--text-strength') === strength;
                }, [theme,fill,(100-amount)+'%']);
                for (const pressed of [true,false]) {
                    await match.click();
                    const current = header.getByRole('button',{name:'Match cursor',pressed,exact:true});
                    await current.waitFor();
                    const info = await current.evaluate(button => {
                        const status = button.querySelector('strong');
                        const text = getComputedStyle(status);
                        const parent = getComputedStyle(button);
                        return { label:status.textContent, color:text.color, ink:parent.color, background:text.backgroundColor,
                            border:text.borderWidth, shadow:text.boxShadow, clipped:button.scrollWidth>button.clientWidth };
                    });
                    await save(header,'match-'+theme+'-'+amount+'-'+(pressed?'on':'off'));
                    assert.equal(info.color,info.ink);
                    assert.equal(info.label,pressed?'On':'Off');
                    assert.equal(info.background,'rgba(0, 0, 0, 0)');
                    assert.equal(info.border,'0px');
                    assert.equal(info.shadow,'none');
                    assert.equal(info.clipped,false);
                }
            }
        }
    } finally {
        await header.evaluate(() => window.api.settingsView.setPointerMatch(false));
        for (const key of ['theme','colors','transparency']) await set(key,snapshot[key]);
    }
}

async function check() {
    const dev = process.argv.includes('--dev');
    let { app, profile, errors, output } = await launch(dev);
    try {
        let header = await app.firstWindow();
        await button(header, 'Skip for now').click({timeout:18000});
        let settings = await panel(app, 'settings');
        await button(settings, 'Controls').click();
        const reset = button(settings, 'Reset transparency');
        await reset.waitFor();
        const zeros = [0,0,0,0];
        const initial = await levels(header, zeros);
        assert.ok([21,24,34].every((v,i) => Math.abs(initial[0][i] - v) <= 1));
        assert.equal(await reset.isDisabled(), true);
        const radio = name => settings.getByRole('radio', { name, exact:true });
        assert.equal(await radio('Dark').isChecked(), true);
        await save(settings, 'dark-controls');
        if (process.platform === 'win32') await checkCursorStatus(header,settings);
        await radio('Dark').press('ArrowRight');
        await header.waitForFunction(() => document.documentElement.dataset.theme === 'light');
        assert.equal(await radio('Light').isChecked(), true);
        assert.equal(await radio('Light').evaluate(el => el.matches(':focus-visible')), true);
        const light = await colors(header);
        assert.ok([251,252,253].every((v,i) => Math.abs(light[0][i] - v) <= 1));
        await app.evaluate(({ app }) => {
            const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
            const { state } = req('./src/features/ask/askService');
            state.currentQuestion = 'How do I add the prices?';
            state.currentResponse = '**Add the values**\n\nUse the built-in function:\n\n' + String.fromCharCode(96).repeat(3) + 'python\nreturn sum(prices)\n' + String.fromCharCode(96).repeat(3);
        });
        await header.locator('.ask-action').click();
        const ask = await panel(app, 'ask');
        await ask.getByLabel('Question', {exact:true}).waitFor();
        assert.equal(await ask.getByRole('checkbox', {name:'Search'}).isDisabled(), true);
        await ask.getByText('Add the values',{exact:true}).waitFor();
        await ask.waitForFunction(() => innerHeight > 160);
        await header.locator('.listen-button').click();
        const listen = await panel(app, 'listen');
        await button(listen, 'Live guide').click();
        await button(listen, 'Start Live guide').waitFor();
        const native = await app.browserWindow(settings);
        if (!await native.evaluate(win => win.isVisible())) await button(header, 'Settings').click();
        await native.dispose();
        await save(settings, 'light-controls');
        const tray = () => settings.getByRole('checkbox', { name:'Show tray icon', exact:true });
        const traySaved = visible => settings.waitForFunction(async visible => {
            const box = document.querySelector('settings-view')?.shadowRoot?.querySelector('[aria-describedby="tray-help"]');
            return box && !box.disabled && box.checked === visible && (await window.api.settingsView.getTraySettings()).showTrayIcon === visible;
        },visible);
        assert.ok(await tray().isChecked());
        assert.equal(await header.evaluate(() => window.api.settingsView.setTrayVisible(false)), false);
        assert.equal((await settings.evaluate(() => window.api.settingsView.setTrayVisible('false'))).success, false);
        await app.evaluate(({ app, Tray }) => {
            const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
            const events = req('./src/bridge/internalBridge');
            const counts = () => ['listen:active','listen:mute','tray:appearance-changed'].map(key => events.listenerCount(key));
            const qa = global.trayCheck = { destroyed:0, tips:[], events, counts, before:counts() };
            const destroy = Tray.prototype.destroy;
            const tooltip = Tray.prototype.setToolTip;
            Tray.prototype.destroy = function () {
                destroy.call(this);
                if (this.isDestroyed()) qa.destroyed++;
            };
            Tray.prototype.setToolTip = function (text) {
                qa.tips.push(text);
                tooltip.call(this,text);
            };
        });
        await tray().press('Space');
        await traySaved(false);
        await tray().evaluate(input => input.scrollIntoView({block:'center'}));
        await save(settings,'tray-off');
        await app.evaluate(() => {
            global.trayCheck.events.emit('listen:active',true,'both');
            global.trayCheck.events.emit('listen:mute',{mic:true});
        });
        assert.deepEqual(await app.evaluate(() => global.trayCheck.tips),[]);
        await tray().check();
        await traySaved(true);
        assert.deepEqual(await app.evaluate(() => global.trayCheck.tips),['Glass · Listen · Mic off']);
        await app.evaluate(() => global.trayCheck.events.emit('listen:active',false));
        await save(settings,'tray-on');
        for (const visible of [false,true,false]) {
            await tray().setChecked(visible);
            await traySaved(visible);
        }
        const cycle = await app.evaluate(() => {
            const qa = global.trayCheck;
            return {destroyed:qa.destroyed,counts:qa.counts(),before:qa.before};
        });
        assert.equal(cycle.destroyed,3);
        assert.deepEqual(cycle.counts,cycle.before);
        await settings.locator('.appearance').evaluate(node => node.scrollIntoView({block:'start'}));
        await save(header, 'light-header');
        await save(ask, 'light-ask');
        await save(listen, 'light-guide');
        const choose = async code => {
            const field = settings.getByRole('textbox',{name:'Hex',exact:true});
            await field.fill(code);
            await field.press('Enter');
        };
        const applied = async (target, hex) => header.waitForFunction(([key, code]) =>
            document.documentElement.style.getPropertyValue('--custom-' + key) === code, [target, hex]);
        await button(settings,'Accent').click();
        await choose('#1F61C3');
        await applied('accent','#1f61c3');
        const square = settings.getByRole('slider',{ name:'Saturation and brightness' });
        await square.press('ArrowDown');
        await settings.getByRole('slider',{ name:'Hue',exact:true }).fill('281');
        await square.scrollIntoViewIfNeeded();
        const bounds = await square.boundingBox();
        assert.ok(Math.abs(bounds.width - bounds.height) < 1);
        await settings.mouse.move(bounds.x + bounds.width/2, bounds.y + bounds.height/2);
        await settings.mouse.down();
        await settings.mouse.move(bounds.x + bounds.width * .8, bounds.y + bounds.height * .25,{ steps:5 });
        const liveColor = await settings.getByRole('textbox',{name:'Hex',exact:true}).inputValue();
        await applied('accent',liveColor.toLowerCase());
        const stored = () => settings.evaluate(async () => (await window.api.settingsView.getDisplay()).colors.light);
        assert.notEqual((await stored()).accent,liveColor.toLowerCase());
        await settings.mouse.up();
        await settings.waitForFunction(async code => (await window.api.settingsView.getDisplay()).colors.light.accent === code,liveColor.toLowerCase());
        await save(settings,'colors-picker');
        await choose('1F61C3');
        await button(settings,'Buttons & fields').click();
        await choose('#FFEDBB');
        await applied('field','#ffedbb');
        assert.deepEqual(await ask.locator('#textInput').evaluate(el => {
            const context = document.createElement('canvas').getContext('2d');
            context.fillStyle = getComputedStyle(el).backgroundColor;
            context.fillRect(0,0,1,1);
            return [...context.getImageData(0,0,1,1).data];
        }),[255,237,187,255]);
        await save(ask,'colors-ask');
        await save(header,'colors-header');
        await button(settings,'Buttons & fields').click();
        await radio('Dark').click();
        await applied('accent','');
        await radio('Light').click();
        await applied('accent','#1f61c3');
        await button(settings,'Reset colors').click();
        await applied('accent','');
        await applied('field','');
        for (const page of [ask, listen, settings]) assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light');
        await checkLayout(app, settings);
        const amounts = [0,0,0,0];
        for (const [i, name] of levelNames.entries()) {
            const track = slider(settings, name);
            assert.equal(await track.inputValue(), '0');
            await track.press('ArrowRight');
            amounts[i] = 1;
            await levels(header, amounts);
            await track.press('End');
            amounts[i] = 100;
            await levels(header, amounts);
            assert.equal(await track.getAttribute('aria-valuetext'), '100%');
        }
        const panelState = await settings.locator('settings-view').evaluate(el => el.getReleaseState());
        assert.ok(panelState.canRelease, JSON.stringify(panelState));
        assert.equal(await reset.isEnabled(), true);
        await save(settings, 'max-transparency');
        await save(header, 'max-header');
        await app.evaluate(({ app }) => {
            const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
            req('./src/bridge/internalBridge').emit('display:reset');
        });
        await levels(header,zeros);
        await settings.locator('#background[aria-valuetext="0%"]').waitFor();
        await slider(settings,'Icons').press('End');
        await reset.click();
        await levels(header, zeros);
        assert.equal(await radio('Light').isChecked(), true);
        const bg = slider(settings, 'Background');
        const rect = await bg.boundingBox();
        await settings.mouse.move(rect.x + 7, rect.y + rect.height / 2);
        await settings.mouse.down();
        await settings.mouse.move(rect.x + rect.width * .65, rect.y + rect.height / 2, {steps:6});
        await header.waitForFunction(() => parseInt(document.documentElement.style.getPropertyValue('--background-strength')) < 65);
        assert.equal((await settings.evaluate(() => window.api.settingsView.getDisplay())).transparency.background, 0);
        await settings.mouse.up();
        const drag = Number(await bg.inputValue());
        assert.ok(drag > 55 && drag < 75, String(drag));
        await settings.waitForFunction(async n => (await window.api.settingsView.getDisplay()).transparency.background === n, drag);
        await reset.click();
        await radio('Dark').click();
        await header.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
        assert.deepEqual(await levels(header, zeros), initial);
        await radio('Light').click();
        await button(settings, 'Models').click();
        await settings.getByRole('combobox', {name:'Instruction for Ask'}).click();
        await save(settings, 'light-options');
        await settings.keyboard.press('Escape');
        await button(settings, 'Controls').click();
        await button(settings, 'Edit shortcuts').click();
        const shortcuts = await panel(app, 'shortcut-settings');
        await button(shortcuts, 'Close').waitFor();
        await save(shortcuts,'light-shortcuts');
        await button(shortcuts, 'Close').click();
        const restored = [32,12,25,7];
        for (const [i, name] of levelNames.entries()) await slider(settings,name).fill(String(restored[i]));
        await levels(header, restored);
        await save(header,'custom-header');
        await save(ask,'custom-ask');
        assert.deepEqual(errors, []);
        await close(app);
        ({ app, errors, output } = await launch(dev, profile));
        header = await app.firstWindow();
        await header.locator('.ask-action').waitFor({ timeout:15000 });
        await levels(header, restored);
        assert.equal(await header.evaluate(() => document.documentElement.dataset.theme), 'light');
        assert.equal(await header.evaluate(async () => (await window.api.settingsView.getTraySettings()).showTrayIcon),false);
        await app.evaluate(({app}) => app.emit('second-instance', {}, [process.execPath], process.cwd()));
        settings = await panel(app,'settings');
        await traySaved(false);
        await tray().check();
        await traySaved(true);
        console.log('Passed tray removal, active audio status, repeated toggles, restart and restore.');
        assert.deepEqual(errors, []);
        console.log('Passed theme defaults, keyboard, layout, independent opacity, live preview, reset, menus and restart.');
    } catch (error) {
        console.error(errors, output.slice(-9).join('').slice(-780));
        throw error;
    } finally {
        await close(app);
        fs.rmSync(profile,{recursive:true,force:true,maxRetries:5});
    }
}
check().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
