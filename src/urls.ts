// IT and FR have been verified by the operator to share equivalent search results.
// Additional marketplaces must be validated before being added to the same scan group.
const SHARED_IT_FR_HOSTS = new Set(['vinted.it', 'vinted.fr']);
const allowedHosts = new Set(['vinted.it','www.vinted.it','vinted.com','www.vinted.com','vinted.co.uk','www.vinted.co.uk','vinted.fr','www.vinted.fr','vinted.de','www.vinted.de','vinted.es','www.vinted.es','vinted.nl','www.vinted.nl','vinted.be','www.vinted.be','vinted.pt','www.vinted.pt','vinted.pl','www.vinted.pl','vinted.at','www.vinted.at','vinted.cz','www.vinted.cz','vinted.lt','www.vinted.lt','vinted.se','www.vinted.se','vinted.dk','www.vinted.dk','vinted.fi','www.vinted.fi','vinted.ro','www.vinted.ro','vinted.hu','www.vinted.hu','vinted.sk','www.vinted.sk']);
// Preserve unknown filters by default; discard only known navigation and tracking parameters.
const ignoredKeys = new Set(['time','search_id','page','order','gclid','fbclid','msclkid','dclid','ttclid']);
const arrayKeys = new Set(['catalog[]','brand_ids[]','size_ids[]','color_ids[]','status_ids[]','material_ids[]','language_book_ids[]']);
const keyAliases: Record<string,string> = {
  catalog: 'catalog[]',brand_ids: 'brand_ids[]',size_ids: 'size_ids[]',
  color_ids: 'color_ids[]',status_ids: 'status_ids[]',material_ids: 'material_ids[]',language_book_ids: 'language_book_ids[]'
};
function parse(input:string):URL {
 const cleaned=input.trim().replaceAll('\\&','&').replaceAll('\\[','[').replaceAll('\\]',']');
 const url=new URL(cleaned);
 if(url.protocol!=='https:'||!allowedHosts.has(url.hostname.toLowerCase())||url.username||url.password)throw Error('Enter a Vinted HTTPS URL');
 if(url.pathname!=='/catalog'&&!/^\/brand\/\d+(?:-[a-zA-Z0-9-]+)?\/?$/.test(url.pathname))throw Error('The URL must point to a Vinted catalog or brand page');
 return url;
}
// Preserve the user's link for the external-link button. Never use it as the shared scan key.
export function normalizeSearchUrl(input:string):string {
 const url=parse(input);url.hash='';return url.toString();
}
export function canonicalSearchUrl(input:string):string {
 const url=parse(input);
 const brand=url.pathname.match(/^\/brand\/(\d+)(?:-[a-zA-Z0-9-]+)?\/?$/);
 const entries=new Map<string,string[]>();
 for(const [rawKey,rawValue] of url.searchParams){
  const key=Object.hasOwn(keyAliases,rawKey)?keyAliases[rawKey]:rawKey;
  if(ignoredKeys.has(key.toLowerCase())||/^utm_/i.test(key)||!rawValue.trim())continue;
  const normalized=key==='search_text'?rawValue.trim().replace(/\s+/g,' ').toLowerCase():arrayKeys.has(key)?rawValue.trim():rawValue;
  if(!entries.has(key))entries.set(key,[]);
  entries.get(key)!.push(normalized);
 }
 if(brand)entries.set('brand_ids[]',[brand[1],...(entries.get('brand_ids[]')||[])]);
 const countryHost=url.hostname.toLowerCase().replace(/^www\./,'');
 // Shared IT/FR scan identity: the Italian endpoint is our stable representative.
 // The user's original country link is kept separately in their subscription.
 const scanHost=SHARED_IT_FR_HOSTS.has(countryHost)?'vinted.it':countryHost;
 const result=new URL('https://www.'+scanHost+'/catalog');
 const keys=[...entries.keys()].sort();
 for(const key of keys){
  const values=entries.get(key)!;
  // Known multi-select filters are sets; unknown repeated values may be order-sensitive.
  const ordered=arrayKeys.has(key)?[...new Set(values)].sort((a,b)=>{if(/^\d+$/.test(a)&&/^\d+$/.test(b))return BigInt(a)<BigInt(b)?-1:BigInt(a)>BigInt(b)?1:0;return a.localeCompare(b)}):values;
  for(const value of ordered)result.searchParams.append(key,value);
 }
 result.searchParams.set('order','newest_first');
 return result.toString();
}
export function catalogUrlForScan(value:string){return canonicalSearchUrl(value)}
export function queryLabel(value:string):string {
 const url=new URL(value);const brand=url.pathname.match(/^\/brand\/\d+(?:-([a-zA-Z0-9-]+))?\/?$/);
 if(brand)return brand[1]?brand[1].split('-').map(s=>s.charAt(0).toUpperCase()+s.slice(1)).join(' '):'Brand';
 const word=url.searchParams.get('search_text')?.trim()||'Catalog';
 const brands=url.searchParams.getAll('brand_ids[]');const sizes=url.searchParams.getAll('size_ids[]');
 return `${word}${brands.length?` · ${brands.length} brand`:''}${sizes.length?` · ${sizes.length} sizes`:''}`;
}
export function itemIdFromUrl(value:string):string|null {try{return new URL(value).pathname.match(/^\/items\/(\d+)(?:-|\/|$)/)?.[1]??null}catch{return null}}
