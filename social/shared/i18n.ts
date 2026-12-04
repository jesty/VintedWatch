import './browser-globals.js';
export const t=(v:string)=>window.SW_I18N?.t(v)||v;
export const date=(v:string)=>window.SW_I18N?.date(v)||new Date(v).toLocaleString();
