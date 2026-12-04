import './browser-globals.js';
export const route=()=>window.location.pathname;
export const profilePath=(path:string)=>{const u=new URL(path,location.origin);if(window.__VW_ACCOUNT_ID__&&window.__VW_ACCOUNT_ID__!==window.__VW_PRINCIPAL_ID__)u.searchParams.set('profile',window.__VW_ACCOUNT_ID__);return u.pathname+u.search};
export const privateImage=(src:string)=>src.startsWith('/api/images/')?profilePath(src):src;
export const feedFromPath=(p:string)=>/^\/social\/f\/([a-z0-9-]{1,100})$/.exec(p)?.[1]||null;
export function localPublicProfile(url:string){try{const u=new URL(url,location.origin);return u.origin===location.origin&&/^\/social\/u\/[a-f0-9]{40}(?:\/index\.html|\/)?$/.test(u.pathname)}catch{return false}}
export function publicationDetailPath(url:string){try{const u=new URL(url,location.origin);const m=/^\/social\/u\/([a-f0-9]{40})\/post\/([a-f0-9-]{36})\/?$/.exec(u.pathname);return u.origin===location.origin&&m?'/social/post/u_'+m[1]+'/'+m[2]:null}catch{return null}}
