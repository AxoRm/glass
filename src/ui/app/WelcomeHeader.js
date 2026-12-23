import { html, LitElement } from '../assets/lit-core-2.7.4.min.js';
import { setupStyles } from './SetupStyles.js';

class WelcomeHeader extends LitElement {
    static styles = setupStyles;

    render() {
        return html`<section>
            <header>Glass <button class="quit" aria-label="Quit Glass" @click=${() => window.api.common.quitApplication()}>×</button></header>
            <h1>Answers alongside your work</h1>
            <p>Ask about your screen or get written answers during a conversation. Choose an AI provider to start.</p>
            <footer><button class="primary" @click=${() => this.apiKeyCallback()}>Connect a model →</button></footer>
            <small>Use your own API key or run a model locally with Ollama.</small>
        </section>`;
    }
}
customElements.define('welcome-header', WelcomeHeader);
