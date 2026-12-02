import {safeHttp,publicURL} from './safe-http.js';
import {database,storageReady} from './sqlite-store.js';

type Cached={image:string|null;expires:number};
type Article={link:string;image:string|null;publishedAt:string};
const DAY=86400_000;
const LIMIT=20000;
const memory=new Map<string,Cached>();
const pending=new Set<string>();
const queue:{url:string;publishedAt:string}[]=[];
let active=0, writes=0;

function candidate(value:unknown,base:string):string|null{
 if(typeof value!=='string'||!value.trim()||value.length>2048)return null;
 try{return publicURL(new URL(value.replace(/&amp;/gi,'&').replace(/&#38;/g,'&'),base).href).href}catch{return null}
}
function attr(tag:string,key:string){
 const m=new RegExp('(?:^|\\s)'+key+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s>]+))','i').exec(tag);
 return m?.[1]||m?.[2]||m?.[3]||'';
}
export function articleImage(html:string,base:string):string|null{
 const tags=html.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)||[];
 for(const key of ['og:image','og:image:url','og:image:secure_url','twitter:image','twitter:image:src']){
  for(const tag of tags){if((attr(tag,'property')||attr(tag,'name')).toLowerCase()===key){const image=candidate(attr(tag,'content'),base);if(image)return image}}
 }
 const imageValue=(v:unknown):string|null=>{
  if(Array.isArray(v)){for(const x of v){const result=imageValue(x);if(result)return result}return null}
  if(v&&typeof v==='object'){const x=v as Record<string,unknown>;return candidate(x.url,base)||candidate(x.contentUrl,base)}
  return candidate(v,base);
 };
 const inspect=(v:unknown,depth=0):string|null=>{
  if(depth>6||!v||typeof v!=='object')return null;
  if(Array.isArray(v)){for(const x of v.slice(0,100)){const result=inspect(x,depth+1);if(result)return result}return null}
  const x=v as Record<string,unknown>;
  const types=Array.isArray(x['@type'])?x['@type']:[x['@type']];
  if(types.some(t=>typeof t==='string'&&/(?:Article|BlogPosting|NewsPosting|WebPage)$/i.test(t))){const image=imageValue(x.image)||imageValue(x.thumbnailUrl);if(image)return image}
  return inspect(x['@graph'],depth+1)||inspect(x.mainEntity,depth+1);
 };
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  if(attr(m[1],'type').toLowerCase()!=='application/ld+json')continue;
  try{const image=inspect(JSON.parse(m[2]));if(image)return image}catch{}
 }
 return null;
}
function read(url:string):Cached|undefined{
 try{if(storageReady()){const row=database().prepare('SELECT image,expires FROM rss_article_images WHERE url=? AND expires>?').get(url,Date.now());return row?{image:typeof row.image==='string'?row.image:null,expires:Number(row.expires)}:undefined}}catch{}
 const value=memory.get(url);return value&&value.expires>Date.now()?value:undefined;
}
function store(url:string,image:string|null){
 const expires=Date.now()+(image?30*DAY:DAY);
 try{if(storageReady()){
  const d=database();
  d.prepare('INSERT INTO rss_article_images(url,image,expires) VALUES(?,?,?) ON CONFLICT(url) DO UPDATE SET image=excluded.image,expires=excluded.expires').run(url,image,expires);
  if(++writes%100===1){d.prepare('DELETE FROM rss_article_images WHERE expires<=?').run(Date.now());d.prepare('DELETE FROM rss_article_images WHERE url IN (SELECT url FROM rss_article_images ORDER BY expires DESC LIMIT -1 OFFSET ?)').run(LIMIT)}
  return;
 }}catch{}
 memory.set(url,{image,expires});while(memory.size>1000){const first=memory.keys().next().value;if(first===undefined)break;memory.delete(first)}
}
async function recover(url:string){
 let image:string|null=null;
 try{
  const result=await safeHttp(url,{timeoutMs:5000,maxBytes:500_000,prefixOnly:true,headers:{Accept:'text/html,application/xhtml+xml','User-Agent':'ownsfera/1.0 RSS reader'}});
  if(/text\/html|application\/xhtml\+xml/i.test(result.contentType))image=articleImage(result.body.toString('utf8'),result.url);
 }catch{}
 store(url,image);
}
function pump(){
 while(active<3&&queue.length){
  const next=queue.shift()!;active++;
  void recover(next.url).catch(()=>{}).finally(()=>{pending.delete(next.url);active--;pump()});
 }
}
export function withArticleImages<T extends Article>(items:T[]):T[]{
 const result=items.map(item=>{
  if(item.image||!item.link||item.link.length>2048)return item;
  let url:string;try{const u=publicURL(item.link);u.hash='';url=u.href}catch{return item}
  const cached=read(url);
  if(cached)return cached.image?{...item,image:cached.image}:item;
  if(!pending.has(url)&&queue.length<120){pending.add(url);queue.push({url,publishedAt:item.publishedAt})}
  return item;
 });
 queue.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
 // Do not await external article requests in the RSS or timeline request.
 pump();
 return result;
}
