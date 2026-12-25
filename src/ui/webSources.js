import { css, html } from './assets/lit-core-2.7.4.min.js';

export const sourceStyles = css`
    .sources {display:flex;align-items:center;gap:8px;overflow-x:auto;flex:none;padding:6px 2px;
        scrollbar-width:thin;font:12px/1.5 system-ui;color:var(--muted);white-space:nowrap}
    .sources a {max-width:22ch;overflow:hidden;text-overflow:ellipsis;flex:none;color:var(--accent-text);
        padding:3px 6px;border-radius:6px;cursor:var(--glass-pointer,default);text-underline-offset:2px}
    .sources a:hover {background:var(--hover)}
    .sources a:focus-visible {outline:2px solid var(--focus);outline-offset:-2px}
`;

export function openReference(event) {
    const link = event.target.closest('a');
    if (!link) return;
    event.preventDefault();
    if (link.protocol === 'https:' && !link.username && !link.password) window.api.common.openExternal(link.href);
}

export function sources(links) {
    if (!links?.length) return '';
    return html`<nav class="sources" aria-label="Web sources" @click=${openReference}>Sources
        ${links.map(ref => html`<a href=${ref.url} title=${ref.title} aria-label=${ref.title + ' · ' + ref.label}>${ref.label}</a>`)}
    </nav>`;
}
