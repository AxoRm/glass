const api = window.api.apiKeyHeader;

export async function connectOllama(model, progress) {
    if (!/^[\w][\w./:-]*$/.test(model) || model.includes('..')) throw new Error('Enter an Ollama model name.');
    const ready = await api.ensureOllamaReady();
    if (!ready?.success) throw new Error('Start Ollama and try again.');
    const status = await window.api.settingsView.getOllamaStatus();
    if (!status?.running) throw new Error('Install Ollama from ollama.com and start it first.');
    const models = status.models || [];
    if (!models.some(m => (m.name || m) === model && m.installed !== false && m.status !== 'available')) {
        progress('Downloading ' + model + '…');
        const result = await api.pullOllamaModel(model);
        if (!result?.success) throw new Error('Could not download that model. Check its name and your connection.');
    }
    const result = await api.validateKey({ provider: 'ollama', key: 'local' });
    if (!result?.success || !(await api.setSelectedModel({ type: 'llm', modelId: model }))) {
        throw new Error('Ollama could not load that model.');
    }
}
