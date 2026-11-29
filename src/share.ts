import {normalizeSearchUrl} from './urls.js';

// A platform share may supply the URL in `url`, `text`, or even `title`.
// This helper is strictly a parser. It does not fetch remote addresses or alter user state.
export function getSharedVintedSearch(params:URLSearchParams):string|null {
 for(const field of ['url','text','title']){
  const value=params.get(field);
  if(!value||value.length>8192)continue;
  const candidates=[value.trim(),...(value.match(/https:\/\/[^\s<>"']+/g)||[])];
  for(const candidate of candidates){
   // Strip punctuation commonly inserted by messengers after a shared link.
   const cleaned=candidate.replace(/[),.;!?]+$/g,'');
   try{return normalizeSearchUrl(cleaned)}catch{}
  }
 }
 return null;
}

/** Extract one safe, absolute web URL from Android PWA share fields. No network access. */
export function getSharedWebLink(params:URLSearchParams):string|null {
 for(const field of ['url','text','title']){
  const value=params.get(field);
  if(!value||value.length>8192)continue;
  const candidates=[value.trim(),...(value.match(/https?:\/\/[^\s<>"']+/gi)||[])];
  for(const candidate of candidates){
   const cleaned=candidate.replace(/[),.;!?]+$/g,'');
   try{
    const url=new URL(cleaned);
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.href.length>2048)return null;
    return url.href;
   }catch{}
  }
 }
 return null;
}
/** Vinted links belong in Actions, even when they are not supported saved searches. */
export function isVintedLink(input:string):boolean{
 try{return /(^|\.)vinted\.(it|fr|com|co\.uk|de|es|nl|be|pt|pl|at|cz|lt|se|dk|fi|ro|hu|sk)$/.test(new URL(input).hostname.toLowerCase())}
 catch{return false}
}
