import { html, LitElement } from '../assets/lit-core-2.7.4.min.js';
import { setupStyles } from './SetupStyles.js';

class WelcomeHeader extends LitElement {
    static styles = setupStyles;
    static properties = { skipping: { state: true }, error: { state: true } };

    render() {
        return html`<section>
            <header>Glass <button class="quit" aria-label="Quit Glass" @click=${() => window.api.common.quitApplication()}>×</button></header>
            <h1>Answers alongside your work</h1>
            <p>Ask about your screen or get written answers during a conversation. Use an API key or a local Ollama model.</p>
            ${this.error ? html`<small role="alert">${this.error}</small>` : html`<small>You can connect later in Settings → Providers.</small>`}
            <footer>
                <button ?disabled=${this.skipping} @click=${this.skipCallback}>${this.skipping ? 'Opening settings…' : 'Skip for now'}</button>
                <button class="primary" ?disabled=${this.skipping} @click=${this.apiKeyCallback}>Connect a model →</button>
            </footer>
        </section>`;
    }
}
customElements.define('welcome-header', WelcomeHeader);
