const Store = require('electron-store');
const { discoverDeviceModels, downloadStarter, starterModel } = require('../common/ai/providers/device');
const whisper = require('../common/services/whisperService');
const { EventEmitter } = require('node:events');

const store = new Store({ name: 'on-device', clearInvalidConfig: false });
const events = new EventEmitter();
const enabled = () => store.get('enabled', false) === true;
const models = () => store.get('models', []);
const selected = () => ({ llm: store.get('llm', null), stt: store.get('stt', null) });
const cliReady = () => whisper.isInstalled();
const getModel = id => models().find(m => m.id === id);
let engines = {};
let scanning;
let downloading;

async function state() {
    const speech = await whisper.getInstalledModels();
    return { enabled: enabled(), ...engines, models: models(), speech, ...selected(), downloading: !!downloading };
}

async function scan() {
    if (scanning) return scanning;
    scanning = Promise.all([discoverDeviceModels(), cliReady()]).then(async ([next, cli]) => {
        engines = { lmstudio: next.lmstudio, ollama: next.ollama, cli };
        store.set('models', next.models);
        const first = next.models.find(m => m.vision) || next.models[0];
        if (!selected().llm && first) store.set('llm', first.id);
        const speech = await whisper.getInstalledModels(true);
        const installed = speech.find(m => m.installed);
        if (!cli || !speech.some(m => m.installed && m.id === selected().stt)) {
            store.set('stt', cli && installed ? installed.id : null);
        }
        events.emit('changed');
        return state();
    }).finally(() => { scanning = null; });
    return scanning;
}

async function configure(change) {
    if (typeof change.enabled === 'boolean') {
        if (change.enabled && require('../common/services/authService').getCurrentUser().isLoggedIn) {
            throw new Error('Sign out before switching to local storage and models.');
        }
        store.set('enabled', change.enabled);
    }
    if (change.llm) {
        if (!getModel(change.llm)) throw new Error('Scan again and choose an installed model.');
        store.set('llm', change.llm);
    }
    if (change.stt) {
        if (!Object.hasOwn(whisper.availableModels, change.stt)) throw new Error('Choose a speech model.');
        await whisper.ensureModelAvailable(change.stt, false);
        store.set('stt', change.stt);
    }
    events.emit('changed');
    return { success: true };
}

async function download(id) {
    if (downloading) throw new Error('Wait for the current download to finish.');
    downloading = id;
    try {
        if (id === 'starter') {
            if (!(await cliReady()) && process.platform !== 'win32') {
                throw new Error('Install whisper-cli first, then download the starter models.');
            }
            if (!getModel('ollama:' + starterModel)) await downloadStarter(progress => events.emit('progress', { progress, model: 'Gemma 3' }));
            await scan();
            if (!getModel('ollama:' + starterModel)) throw new Error('Start Ollama and scan for models again.');
            await whisper.ensureModelAvailable('whisper-tiny');
            engines.cli = true;
            return configure({ llm: 'ollama:' + starterModel, stt: 'whisper-tiny' });
        }
        if (!Object.hasOwn(whisper.availableModels, id)) throw new Error('Choose a speech model.');
        await whisper.ensureModelAvailable(id);
        engines.cli = true;
        return configure({ stt: id });
    } finally { downloading = null; }
}

function info(type) {
    const id = selected()[type];
    if (!id) return null;
    if (type === 'stt') return { provider: 'whisper', model: id, apiKey: 'local' };
    const model = getModel(id);
    return model ? { provider: 'device', model: id, apiKey: 'local', vision: model.vision } : null;
}

module.exports = { enabled, models, selected, getModel, state, scan, configure, download, info, events };
