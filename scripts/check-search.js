const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch, close, panel } = require('./check-package');

const button = (page, name) => page.getByRole('button', { name, exact:true });
const search = page => page.getByRole('checkbox', { name:'Search', exact:true });
const save = async (page, name) => {
    if (!process.argv.includes('--snapshots')) return;
    await page.waitForTimeout(150);
    await page.screenshot({path:'output/playwright/theme/' + name + '.png', omitBackground:true});
};

async function check() {
    const { app, errors, profile, output } = await launch(process.argv.includes('--dev'));
    try {
        const header = await app.firstWindow();
        await button(header, 'Skip for now').click({timeout:18000});
        const settings = await panel(app,'settings');
        await button(settings,'Controls').click();
        await settings.getByRole('radio',{name:'Light'}).check();
        await button(settings,'Close settings').click();
        await app.evaluate(({ app, shell, screen, desktopCapturer, nativeImage }) => {
            const req = (typeof require === 'function' ? require : process.getBuiltinModule('module').createRequire(app.getAppPath() + '/package.json'))('node:module').createRequire(app.getAppPath() + '/package.json');
            const qa = global.qa = { requests:[], opened:[], frames:[], req };
            shell.openExternal = async url => { qa.opened.push(url); };
            const models = req('./src/features/common/services/modelStateService');
            models.getCurrentModelInfo = async () => ({provider:'openai', model:'gpt-5.4', apiKey:'test'});
            req('./src/features/common/repositories/providerSettings').getByProvider = async () => ({api_key:'test'});
            desktopCapturer.getSources = async () => [{display_id:String(screen.getPrimaryDisplay().id),
                thumbnail:qa.thumbnail || nativeImage.createFromBitmap(Buffer.alloc(160 * 90 * 4, 240), {width:160,height:90})}];
            const fetch = global.fetch;
            global.fetch = async (url, init) => {
                if (url !== 'https://api.openai.com/v1/responses') {
                    if (String(url).startsWith('https:')) throw Error('Unexpected request in search test');
                    return fetch(url, init);
                }
                const body = JSON.parse(init.body);
                qa.requests.push(body);
                if (!body.tools) return new Response('data: {"delta":"Plain answer."}\n\n');
                return Response.json({output:[
                    {type:'web_search_call',status:'completed'},
                    {type:'message',content:[{type:'output_text',text:'Use the project documentation to check the release notes.',
                        annotations:[{type:'url_citation',url:'https://docs.example.org/notes',title:'Release notes'}]}]},
                ]});
            };
            const { RealtimeSession } = req('./src/features/listen/realtimeSession');
            const start = RealtimeSession.prototype.start;
            class Socket extends (req('node:events').EventEmitter) {
                static OPEN = 1;
                constructor() {
                    super();
                    this.readyState = 1;
                    qa.socket = this;
                    queueMicrotask(() => this.emit('open'));
                }
                receive(message) { this.emit('message', JSON.stringify(message)); }
                send(data) {
                    const frame = JSON.parse(data);
                    if (frame.type === 'session.update') this.receive({type:'session.updated'});
                    if (frame.type !== 'response.create') return;
                    qa.frames.push(frame);
                    const id = 'r-' + qa.frames.length;
                    const name = frame.response.tools?.[0]?.name;
                    this.receive({type:'response.created',response:{id}});
                    if (!name) this.receive({type:'response.output_text.delta',response_id:id,delta:'[ANSWER] A direct answer.'});
                    const args = name === 'show_step' ? qa.target || {hint:'Choose Save.', action:'highlight',box:[695,718,821,794],text:'',font:'sans',task:'Save settings'}
                        : {query:'Latest project release notes?'};
                    if (qa.nextScreen && name === 'show_step') {
                        Object.assign(qa, qa.nextScreen);
                        qa.nextScreen = null;
                    }
                    this.receive({type:'response.done',response:{id,status:'completed',output:name ? [
                        {type:'function_call',name,arguments:JSON.stringify(args)},
                    ] : []}});
                }
                ping() {}
                close() {this.readyState = 3;}
            }
            RealtimeSession.prototype.start = function (options) { return start.call(this, options, Socket); };
        });
        await header.locator('.ask-action').click();
        const ask = await panel(app,'ask');
        await ask.locator('input[aria-description^="Search"]:enabled').waitFor();
        assert.equal(await search(ask).isChecked(), false);
        const screen = ask.getByRole('checkbox',{name:'Screen',exact:true});
        await screen.uncheck();
        await search(ask).check();
        await ask.getByLabel('Question',{exact:true}).fill('Where are the project release notes?');
        await button(ask,'Submit').click();
        const link = page => page.getByRole('link',{name:/Release notes/});
        await link(ask).waitFor();
        assert.equal(await app.evaluate(() => global.qa.requests[0].input.at(-1).content.length), 1);
        await save(ask,'search-ask');
        assert.equal((await ask.locator('#responseContainer').innerText()).trim(), 'Use the project documentation to check the release notes.');
        await link(ask).click();
        await screen.check();
        await ask.getByLabel('Question',{exact:true}).fill('Find the public documentation for this screen.');
        await button(ask,'Submit').click();
        await ask.getByText('Find the public documentation', {exact:false}).first().waitFor();
        await link(ask).waitFor();
        assert.equal(await app.evaluate(() => global.qa.requests[1].input.at(-1).content[1].type), 'input_image');
        await search(ask).uncheck();
        await button(ask,'Submit').click();
        await ask.getByText('Plain answer.').waitFor();
        assert.equal(await link(ask).count(), 0);
        await button(ask,'Close answer').click();
        await header.locator('.listen-button').click();
        const listen = await panel(app,'listen');
        await button(listen,'Realtime').click();
        await listen.getByRole('combobox',{name:'Audio source'}).click();
        await listen.getByRole('option',{name:'Microphone',exact:true}).click();
        await listen.evaluate(() => {
            const audio = new AudioContext();
            navigator.mediaDevices.getUserMedia = async () => audio.createMediaStreamDestination().stream;
        });
        assert.equal(await search(listen).isChecked(), false);
        await search(listen).check();
        await save(listen,'search-setup');
        await button(listen,'Start Realtime').click();
        await button(listen,'Mute mic').waitFor({timeout:15000});
        await listen.getByRole('button',{name:/Attach screen/}).waitFor();
        const speak = id => app.evaluate((_,id) => global.qa.socket.receive({type:'input_audio_buffer.committed',item_id:id}), id);
        await speak('first');
        await link(listen).waitFor();
        await save(listen,'search-live');
        await link(listen).click();
        assert.deepEqual(await app.evaluate(() => global.qa.opened), ['https://docs.example.org/notes','https://docs.example.org/notes']);
        await search(listen).uncheck();
        await speak('second');
        await listen.getByText('A direct answer.').waitFor();
        assert.deepEqual(await app.evaluate(() => global.qa.requests.map(r => !!r.tools)), [true,true,false,true]);
        await button(listen,'Stop').click();
        await button(listen,'Done').click();
        await header.locator('.listen-button').click();
        await button(listen,'Live guide').click();
        assert.equal(await search(listen).count(), 0);
        await button(listen,'Start Live guide').click();
        await button(listen,'Hide highlight').waitFor();
        const overlay = app.windows().find(page => page.url().endsWith('/overlay.html'));
        await overlay.locator('#target').waitFor();
        const target = await overlay.locator('#target').evaluate(async el => {
            await Promise.all(el.getAnimations().map(anim => anim.finished));
            const rect = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return { coversButton:rect.left < innerWidth * .758 && rect.right > innerWidth * .758 &&
                rect.top < innerHeight * .75 && rect.bottom > innerHeight * .75,
                border:Math.round(parseFloat(style.borderWidth) * devicePixelRatio), dpr:devicePixelRatio,
                opacity:style.opacity, theme:document.documentElement.dataset.theme };
        });
        assert.deepEqual(target,{coversButton:true, border:Math.max(1, Math.floor(2 * target.dpr)), dpr:target.dpr, opacity:'1', theme:'light'});
        const pixels = await app.evaluate(async ({ BrowserWindow }) => {
            const win = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/overlay.html'));
            const capture = await win.webContents.capturePage();
            const data = capture.toBitmap();
            let green = 0;
            for (let i = 0; i < data.length; i += 4) {
                if (data[i+1] > 220 && data[i+2] < 130 && data[i+3] > 180) green++;
            }
            return green;
        });
        assert.ok(pixels > 100, 'The guide did not paint the target border: ' + pixels);
        await save(listen,'search-guide');
        await save(overlay,'guide-frame');
        const rows = await header.evaluate(() => {
            const canvas = document.createElement('canvas');
            canvas.width = 1994;
            canvas.height = 1172;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fffefa';
            ctx.fillRect(0,0,canvas.width,canvas.height);
            ctx.strokeStyle = '#c9d6d3';
            ctx.lineWidth = 1.5;
            ctx.font = '15px Arial';
            ctx.fillStyle = '#173d36';
            ['Personal','Friends','Work','Family'].forEach((value,i) => {
                ctx.beginPath();
                ctx.roundRect(548,356+53*i,774,44,8);
                ctx.stroke();
                ctx.fillText(value,600,383+53*i);
            });
            return canvas.toDataURL();
        });
        await app.evaluate(({nativeImage},image) => {
            global.qa.thumbnail = nativeImage.createFromDataURL(image);
            global.qa.target = {hint:'Choose Family.',action:'highlight',box:[105,416,849,470],row:[4,4],text:'',font:'sans',task:'Choose profile'};
        }, rows);
        await listen.getByRole('button',{name:/Check now/}).click();
        await listen.getByText('Choose Family.').waitFor();
        const bounds = () => overlay.locator('#target').evaluate(async el => {
            await Promise.all(el.getAnimations().map(anim => anim.finished));
            const r = el.getBoundingClientRect();
            return [(r.left+4)/innerWidth,(r.top+4)/innerHeight,(r.right-4)/innerWidth,(r.bottom-4)/innerHeight].map(n=>Math.round(1000*n));
        });
        const edges = await bounds();
        assert.ok(edges.every((n,i)=>Math.abs(n-[275,439,663,477][i]) < 4), JSON.stringify(edges));
        console.log('Corrected row edges in the rendered overlay:',edges);
        await app.evaluate(({nativeImage}) => {
            const qa = global.qa;
            qa.target = { ...qa.target, hint:'Choose Work.', row:[3,4], box:[117,303,731,340] };
            const next = qa.thumbnail.toBitmap();
            for (let i=0; i<next.length; i+=4) {
                next[i] = 255 - next[i];
                next[i+1] = 255 - next[i+1];
                next[i+2] = 255 - next[i+2];
            }
            qa.nextScreen = {
                thumbnail:nativeImage.createFromBitmap(next,qa.thumbnail.getSize()),
                target:{ ...qa.target, hint:'Choose Friends.', row:[2,4], box:[117,426,731,463] },
            };
        });
        await listen.getByRole('button',{name:/Check now/}).click();
        await listen.getByText('Waiting for next check', {exact:true}).waitFor();
        assert.equal(await listen.locator('.guide-body .hint').count(),0);
        assert.equal(await button(listen,'Copy step').count(),0);
        await listen.getByText('Choose Friends.', {exact:true}).waitFor({timeout:11000});
        const corrected = await bounds();
        assert.ok(corrected.every((n,i)=>Math.abs(n-[275,349,663,387][i]) < 4),JSON.stringify(corrected));
        console.log('Discarded a delayed response and aligned the next highlight:',corrected);
        await button(listen,'Stop').click();
        assert.deepEqual(errors, []);
        console.log('Passed Ask search on/off with/without screen, links, Realtime toggle and Live guide function output. Highlight pixels:',pixels);
    } catch (error) {
        console.error(errors, output.slice(-9).join('').slice(-1000));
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
