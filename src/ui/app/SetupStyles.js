import { css } from '../assets/lit-core-2.7.4.min.js';

export const setupStyles = css`
    :host { display:block; box-sizing:border-box; height:100vh; padding:2px;
        font:14px/1.5 "Segoe UI",system-ui,sans-serif; color:#f5f7fb; color-scheme:dark }
    * { box-sizing:border-box; cursor:var(--glass-pointer, default) }
    form,section { height:100% }
    section { padding:23px 27px; display:flex; flex-direction:column; gap:13px;
        overflow:auto; background:#171b26; clip-path:inset(0 round 18px) }
    section > * { flex-shrink:0 }
    section::-webkit-scrollbar { width:7px }
    section::-webkit-scrollbar-track { margin-block:18px }
    section::-webkit-scrollbar-thumb { background:#515869; border-radius:4px }
    header,footer { display:flex; align-items:center; justify-content:space-between; gap:12px }
    header { --glass-grip:1; -webkit-app-region:var(--glass-drag-region, drag); font-weight:600; color:#abf2da; font-size:16px }
    footer {margin-top:auto; flex-wrap:wrap}
    .welcome {gap:6px}
    .welcome button {font-size:13px;padding:6px 8px}
    h1 { font-size:23px; letter-spacing:-.7px; line-height:1.2; margin:0; font-weight:600 }
    p { margin:0; color:#c1c8d6 }
    label {display:grid; grid-template-columns:minmax(0,1fr); gap:6px; font-size:13px}
    glass-select { --field-height:38px }
    button,input { --glass-grip:0; -webkit-app-region:no-drag; min-height:38px; padding:6px 12px; font:inherit;
        color:inherit; border:1px solid #454c5e; background:#252936; border-radius:10px; min-width:0 }
    input::placeholder {color:#bac2ce}
    button { cursor:var(--glass-pointer, default); font-weight:600; overflow-wrap:anywhere }
    footer button {flex:1 1 max-content; max-width:100%; text-wrap:balance}
    button:hover { background:#394052 }
    button.primary { flex-grow:3; background:#abf2da; color:#152921; border-color:transparent }
    button.primary:hover {background:#cafbeb}
    button.quit { background:transparent; min-height:30px; width:30px; padding:0; font-size:20px; line-height:1; border:none; color:#d5dae5 }
    button.quit:hover {background:#353b48}
    :focus-visible { outline:2px solid #abf2da; outline-offset:2px }
    :disabled { opacity:.62; cursor:var(--glass-pointer, default) }
    [role=alert] { color:#ffb6bd }
    small,small p {font-size:12px;line-height:1.4;color:#bec6d6}
`;
