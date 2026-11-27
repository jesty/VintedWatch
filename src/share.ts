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
