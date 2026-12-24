import { html, LitElement } from '../assets/lit-core-2.7.4.min.js';
import { connectOllama } from './connectOllama.js';
import { setupStyles } from './SetupStyles.js';
import '../GlassSelect.js';

const api = window.api.apiKeyHeader;



class ApiKeyHeader extends LitElement {
    static styles = setupStyles;
    static properties = { provider: {}, choices: {}, error: {}, busy: {}, skipping: { state: true } };

    constructor() {
        super();
        this.provider = 'openai';
        this.choices = [];
    }

    async connectedCallback() {
        super.connectedCallback();
        try {
            const config = await api.getProviderConfig();
            this.choices = Object.entries(config).filter(([id, p]) =>
                id === 'ollama' || (id !== 'openai-glass' && p.llmModels.length))
                .map(([id, p]) => ({ id, name:p.name }));
            if (!this.choices.some(item => item.id === this.provider)) this.provider = this.choices[0]?.id;
        } catch { this.error = 'Could not load providers. Reopen this step.'; }
    }

    async submit(event) {
        event.preventDefault();
        if (this.busy || this.skipping) return;
        const field = this.shadowRoot.querySelector('input');
        const key = field.value.trim();
        this.busy = 'Connecting…';
        this.error = '';
        try {
            if (this.provider === 'ollama') {
                await connectOllama(key, text => this.busy = text);
            } else {
                const result = await api.validateKey({ provider: this.provider, key });
                if (!result?.success) throw new Error(result?.error || 'Check your API key.');
            }
            field.value = '';
            await this.stateUpdateCallback(await window.api.common.getCurrentUser());
        } catch (error) {
            this.error = error.message || 'Check your connection and try again.';
        } finally { this.busy = ''; }
    }

    render() {
        const local = this.provider === 'ollama';
        const disabled = !!this.busy || this.skipping;
        return html`<form @submit=${this.submit}><section>
            <header>Glass <button type="button" class="quit" aria-label="Quit Glass" @click=${() => window.api.common.quitApplication()}>×</button></header>
            <h1>Connect a model</h1>
            <glass-select label="Provider" .options=${this.choices} .value=${this.provider}
                ?disabled=${disabled} @pick=${e => {
                this.shadowRoot.querySelector('input').value = '';
                this.provider = e.detail;
                this.error = '';
            }}></glass-select>
            <label>${local ? 'Ollama model' : 'API key'}
                <input required ?disabled=${disabled} type=${local ? 'text' : 'password'} autocomplete="off" spellcheck="false"
                    placeholder=${local ? 'e.g. llama3.2:3b' : 'Paste your key here'}>
            </label>
            ${this.error ? html`<small role="alert">${this.error}</small>` : html`<small>${local
                ? 'Start Ollama first. Glass downloads the model if needed.'
                : this.provider === 'openai' ? 'OpenAI bills API use separately from a ChatGPT subscription.'
                : 'You can add OpenAI for Realtime in Settings. API charges may apply.'}</small>`}
            <footer>
                <button type="button" ?disabled=${disabled} @click=${this.backCallback}>Back</button>
                <button type="button" ?disabled=${disabled} @click=${this.skipCallback}>${this.skipping ? 'Opening settings…' : 'Skip for now'}</button>
                <button class="primary" ?disabled=${disabled || !this.choices.length}>${this.busy || (local ? 'Load model' : 'Connect')}</button>
            </footer>
        </section></form>`;
    }
}
customElements.define('apikey-header', ApiKeyHeader);
