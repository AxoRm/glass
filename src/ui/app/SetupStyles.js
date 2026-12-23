import { css } from '../assets/lit-core-2.7.4.min.js';

export const setupStyles = css`
    :host { display:block; font:14px/1.5 "Segoe UI",system-ui,sans-serif; color:#f5f7fb; color-scheme:dark }
    * { box-sizing:border-box }
    section { padding:24px 28px; height:100vh; display:flex; flex-direction:column; gap:13px;
        overflow:auto; background:radial-gradient(ellipse at 92% -45%,#255452,transparent 58%),#151822;
        border:1px solid #414753; border-radius:20px; }
    header,footer { display:flex; align-items:center; justify-content:space-between; gap:12px }
    header { -webkit-app-region:drag; font-weight:600; color:#abf2da; font-size:16px }
    footer {margin-top:auto}
    h1 { font-size:23px; letter-spacing:-.7px; line-height:1.2; margin:0; font-weight:600 }
    p { margin:0; color:#c1c8d6 }
    label {display:grid; gap:6px; font-size:13px}
    button,input,select { -webkit-app-region:no-drag; min-height:38px; padding:6px 12px; font:inherit;
        color:inherit; border:1px solid #454c5e; background:#252936; border-radius:10px; min-width:0 }
    input::placeholder {color:#bac2ce}
    button,select { cursor:pointer }
    button { font-weight:600 }
    button:hover { background:#394052 }
    button.primary { flex:1; background:#abf2da; color:#152921; border-color:transparent }
    button.primary:hover {background:#cafbeb}
    button.quit { background:transparent; min-height:30px; width:30px; padding:0; font-size:20px; line-height:1; border:none; color:#d5dae5 }
    button.quit:hover {background:#353b48}
    :focus-visible { outline:2px solid #abf2da; outline-offset:2px }
    :disabled { opacity:.62; cursor:default }
    [role=alert] { color:#ffb6bd }
    small,small p {font-size:12px;line-height:1.4;color:#bec6d6}
`;
