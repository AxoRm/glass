const fetch = require('node-fetch');
const { convertMessagesToOllamaFormat } = require('./ollama');
const { StringDecoder } = require('node:string_decoder');

let studio;
const ollamaUrl = 'http://127.0.0.1:11434/api/';
const starterModel = 'gemma3:4b';

function client() {
    if (!studio) {
        const { LMStudioClient } = require('@lmstudio/sdk');
        studio = new LMStudioClient();
    }
    return studio;
}

async function timed(work, ms) {
    let timer;
    try {
        return await Promise.race([work, new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Start LM Studio and try again.')), ms);
        })]);
    } finally { clearTimeout(timer); }
}

async function ollama(route, body, signal = AbortSignal.timeout(3000)) {
    const response = await fetch(ollamaUrl + route, {
        method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal, redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) throw new Error('Ollama could not complete the request. Check that the model is installed.');
    return response;
}

function localStudioModels(rows) {
    return rows.filter(m => m.deviceIdentifier === null && m.modelKey && m.type === 'llm').map(m => ({
        id: 'lmstudio:' + m.modelKey, name: 'LM Studio · ' + (m.displayName || m.modelKey), vision: Boolean(m.vision),
    }));
}

async function studioModels() {
    return localStudioModels(await timed(client().system.listDownloadedModels('llm'), 5000));
}

async function ollamaModels(only) {
    const { models } = await (await ollama('tags')).json();
    const local = models.filter(m => m.name && (!only || only === m.name) && !m.remote_model && !m.remote_host && !/(:|-)cloud($|-)/i.test(m.name));
    const result = [];
    for (let i = 0; i < local.length; i += 4) {
        const group = await Promise.allSettled(local.slice(i, i + 4).map(async ({ name }) => {
            const info = await (await ollama('show', { model: name })).json();
            if (info.remote_model || info.remote_host || !info.capabilities?.includes('completion')) return null;
            return { id: 'ollama:' + name, name: 'Ollama · ' + name, vision: info.capabilities.includes('vision') };
        }));
        result.push(...group.map(item => item.value).filter(Boolean));
    }
    return result;
}

async function discoverDeviceModels() {
    const [lm, ol] = await Promise.allSettled([studioModels(), ollamaModels()]);
    const models = [...(lm.value || []), ...(ol.value || [])];
    return { models: [...new Map(models.map(m => [m.id, m])).values()], lmstudio: !!lm.value, ollama: !!ol.value };
}

async function* lines(response) {
    const decoder = new StringDecoder('utf8');
    let pending = '';
    for await (const chunk of response.body) {
        pending += decoder.write(chunk);
        const parts = pending.split('\n');
        pending = parts.pop();
        for (const part of parts) if (part.trim()) yield JSON.parse(part);
    }
    pending += decoder.end();
    if (pending.trim()) yield JSON.parse(pending);
}

async function downloadStarter(progress) {
    const response = await ollama('pull', { model: starterModel, stream: true }, AbortSignal.timeout(3600000));
    let ok = false;
    for await (const item of lines(response)) {
        if (item.error) throw new Error('Ollama could not download Gemma 3.');
        if (item.total && item.completed) progress(Math.round(100 * item.completed / item.total));
        if (item.status === 'success') ok = true;
    }
    if (!ok) throw new Error('The model download did not finish. Check Ollama and try again.');
}

async function* answer({ model, signal, temperature = 0.3, maxTokens = 2048 }, messages) {
    if (!/^(lmstudio|ollama):./.test(model)) throw new Error('Select a local model in Settings → Local.');
    signal?.throwIfAborted();
    const isStudio = model.startsWith('lmstudio:');
    const key = model.slice(model.indexOf(':') + 1);
    const input = convertMessagesToOllamaFormat(messages);
    const choices = await (isStudio ? studioModels() : ollamaModels(key)).catch(() => {
        throw new Error('Start ' + (isStudio ? 'LM Studio' : 'Ollama') + ' and scan again in Settings → Local.');
    });
    const selected = choices.find(m => m.id === model);
    if (!selected) throw new Error('This model is no longer available locally. Check Settings → Local.');
    if (input.some(m => m.images?.length) && !selected.vision) {
        throw new Error('This is a text-only model. Choose a vision model in Settings → Local.');
    }
    signal?.throwIfAborted();
    if (isStudio) {
        const c = client();
        const loaded = (await c.llm.listLoaded()).find(m => m.modelKey === key);
        const instance = loaded || await c.llm.model(key, { signal, ttl: 300, verbose: false });
        const info = await instance.getModelInfo();
        if (info?.deviceIdentifier !== null || info.modelKey !== key) throw new Error('Choose a model stored on this computer.');
        const chat = [];
        for (const msg of input) {
            const entry = { role: msg.role, content: msg.content };
            if (msg.images) entry.images = await Promise.all(msg.images.map(data => c.files.prepareImageBase64('screen.jpg', data)));
            chat.push(entry);
        }
        signal?.throwIfAborted();
        const prediction = instance.respond(chat, { temperature, maxTokens, signal });
        for await (const part of prediction) {
            if (part.reasoningType === 'none' && part.content) yield part.content;
        }
    } else {
        const response = await ollama('chat', {
            model: key, messages: input, stream: true, options: { temperature, num_predict: maxTokens },
        }, signal || AbortSignal.timeout(180000));
        for await (const item of lines(response)) {
            if (item.error) throw new Error('Ollama failed to answer. Check the selected model.');
            if (item.message?.content) yield item.message.content;
        }
    }
}

function createLLM(options) {
    return { async chat(messages) {
        let content = '';
        for await (const piece of answer(options, messages)) content += piece;
        return { content };
    } };
}

function createStreamingLLM(options) {
    return { async streamChat(messages) {
        const parts = answer(options, messages);
        const encoder = new TextEncoder();
        const body = new ReadableStream({
            async pull(controller) {
                const part = await parts.next();
                if (part.done) return controller.close();
                controller.enqueue(encoder.encode('data: ' + JSON.stringify({ delta: part.value }) + '\n\n'));
            },
            cancel: () => parts.return(),
        });
        return { ok: true, body };
    } };
}

module.exports = { createLLM, createStreamingLLM, discoverDeviceModels, localStudioModels, answer, downloadStarter, starterModel };
