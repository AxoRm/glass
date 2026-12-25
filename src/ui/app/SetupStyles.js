import { css } from '../assets/lit-core-2.7.4.min.js';

export const setupStyles = css`
    :host { display:block; box-sizing:border-box; height:100vh; padding:2px;
        font:14px/1.5 "Segoe UI",system-ui,sans-serif; color:color-mix(in srgb,light-dark(#18262d,#f5f7fb) var(--text-strength),transparent) }
    * { box-sizing:border-box; cursor:var(--glass-pointer, default) }
    form,section { height:100% }
    section { padding:23px 27px; display:flex; flex-direction:column; gap:13px;
        overflow:auto; background:var(--setup); clip-path:inset(0 round 18px) }
    section > * { flex-shrink:0 }
    section::-webkit-scrollbar { width:7px }
    section::-webkit-scrollbar-track { margin-block:18px }
    section::-webkit-scrollbar-thumb { background:var(--thumb); border-radius:4px }
    header,footer { display:flex; align-items:center; justify-content:space-between; gap:12px }
    header { --glass-grip:1; -webkit-app-region:var(--glass-drag-region, drag); font-weight:600; color:var(--accent-text); font-size:16px }
    footer {margin-top:auto; flex-wrap:wrap}
    .welcome {gap:6px}
    .welcome button {font-size:13px;padding:6px 8px}
    h1 { font-size:23px; letter-spacing:-.7px; line-height:1.2; margin:0; font-weight:600 }
    p { margin:0; color:color-mix(in srgb,light-dark(#465865,#c1c8d6) var(--text-strength),transparent) }
    label {display:grid; grid-template-columns:minmax(0,1fr); gap:6px; font-size:13px}
    glass-select { --field-height:38px }
    button,input { --glass-grip:0; -webkit-app-region:no-drag; min-height:38px; padding:6px 12px; font:inherit;
        color:var(--field-ink,inherit); border:1px solid color-mix(in srgb,light-dark(#87979f,#454c5e) var(--controls-strength),transparent); background:color-mix(in srgb,var(--custom-field,light-dark(#fff,#252936)) var(--controls-strength),transparent); border-radius:10px; min-width:0 }
    input::placeholder {color:var(--field-ink,var(--placeholder))}
    button { cursor:var(--glass-pointer, default); font-weight:600; overflow-wrap:anywhere }
    footer button {flex:1 1 max-content; max-width:100%; text-wrap:balance}
    button:hover { background:var(--field-hover) }
    button.primary { flex-grow:3; background:var(--accent-fill); color:var(--on-accent); border-color:transparent }
    button.primary:hover {background:var(--accent-hover)}
    button.quit { background:transparent; min-height:30px; width:30px; padding:0; font-size:20px; line-height:1; border:none; color:color-mix(in srgb,light-dark(#30424c,#d5dae5) var(--icons-strength),transparent) }
    button.quit:hover {background:var(--hover)}
    :focus-visible { outline:2px solid var(--focus); outline-offset:2px }
    :disabled { opacity:.62; cursor:var(--glass-pointer, default) }
    [role=alert] { color:var(--danger) }
    small,small p {font-size:12px;line-height:1.4;color:color-mix(in srgb,light-dark(#465865,#bec6d6) var(--text-strength),transparent)}
`;
