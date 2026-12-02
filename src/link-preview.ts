import {safeHttp,publicURL} from './safe-http.js';
import {articleImage} from './rss-article-images.js';
import {ByteLru,WorkGate} from './performance.js';

export type Quote={author:string;authorUrl:string;avatar:string;publishedAt:string;kind:'post'|'story';ageRating?:13|16|18;adv?:boolean;aiGenerated?:boolean};
export function publicationReference(raw:string){try{const u=new URL(raw);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)return null;const m=/^\/social\/u\/([a-f0-9]{40})\/post\/([a-f0-9-]{36})$/.exec(u.pathname);return m?{owner:'u_'+m[1],id:m[2],origin:u.origin}:null}catch{return null}}

export type LinkPreview={quote?:Quote;url:string;title:string;description:string;image:string;host:string};
type Cached={preview:LinkPreview;expires:number};
const cache=new ByteLru<Cached>(8_000_000,2000,86400_000);
const pending=new Map<string,Promise<LinkPreview>>();
const gate=new WorkGate(3,60);
const headers={'User-Agent':'ownsfera/1.0 Link preview'};
const text=(v:unknown,max:number)=>typeof v==='string'?v.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
export function decodePreviewEntities(v:string){return v.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|quot|apos|lt|gt);/gi,(m,k:string)=>{const a:Record<string,string>={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'};if(k[0]!=='#')return a[k.toLowerCase()]||m;const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):m})}
function attr(tag:string,key:string){const m=new RegExp('(?:^|\\s)'+key+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s>]+))','i').exec(tag);return decodePreviewEntities(m?.[1]||m?.[2]||m?.[3]||'')}
function urlOf(value:unknown,base:string){if(typeof value!=='string'||!value.trim()||value.length>2048)return '';try{return publicURL(new URL(decodePreviewEntities(value),base).href).href}catch{return ''}}
export function discoverOEmbed(html:string,base:string){
 for(const tag of html.match(/<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)||[]){
  if(!attr(tag,'rel').toLowerCase().split(/\s+/).includes('alternate')||attr(tag,'type').toLowerCase().split(';')[0].trim()!=='application/json+oembed')continue;
  const href=urlOf(attr(tag,'href'),base);if(href)return href;
 }
 return '';
}
export function providerOEmbed(raw:string){
 const u=publicURL(raw);let endpoint='';
 if(['www.youtube.com','youtube.com','m.youtube.com','youtu.be'].includes(u.hostname))endpoint='https://www.youtube.com/oembed';
 else if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(u.hostname))endpoint='https://vimeo.com/api/oembed.json';
 else if(u.hostname==='open.spotify.com')endpoint='https://open.spotify.com/oembed';
 else if(['www.flickr.com','flickr.com','flic.kr'].includes(u.hostname))endpoint='https://www.flickr.com/services/oembed/';
 if(!endpoint)return '';
 const result=new URL(endpoint);result.searchParams.set('url',u.href);result.searchParams.set('format','json');return result.href;
}
export function extractPreview(html:string,base:string){
 let title='',description='';
 const tags=html.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)||[];
 const values=new Map<string,string>();
 for(const tag of tags){const key=(attr(tag,'property')||attr(tag,'name')).toLowerCase(),value=attr(tag,'content');if(key&&value&&!values.has(key))values.set(key,value)}
 title=text(values.get('og:title')||values.get('twitter:title')||decodePreviewEntities(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]||''),180);
 description=text(values.get('og:description')||values.get('twitter:description')||values.get('description'),500);
 return {title,description,image:articleImage(html,base)||''};
}
export function quoteFromOEmbed(data:unknown,target:string):Quote|undefined{
 if(!publicationReference(target)||!data||typeof data!=='object')return;
 const v=data as Record<string,unknown>,ref=publicationReference(target)!;
 if(v.provider_name!=='ownsfera'||v._ownsfera_publication!==true||v.version!=='1.0'||typeof v.author_url!=='string')return;
 const authorUrl=urlOf(v.author_url,target);if(authorUrl!==ref.origin+'/social/u/'+ref.owner.slice(2)+'/')return;
 const ageRating=v._ownsfera_age===13||v._ownsfera_age===16||v._ownsfera_age===18?v._ownsfera_age:undefined;
 return {author:text(v.author_name,100)||'ownsfera',authorUrl,avatar:urlOf(v._ownsfera_avatar,target),publishedAt:text(v._ownsfera_published,50),kind:v._ownsfera_kind==='story'?'story':'post',ageRating,adv:v._ownsfera_adv===true,aiGenerated:v._ownsfera_ai===true};
}
export function mergeOEmbed(preview:{title:string;description:string;image:string},data:unknown,base:string){
 if(!data||typeof data!=='object'||Array.isArray(data))return preview;
 const v=data as Record<string,unknown>;
 const image=urlOf(v.thumbnail_url,base)||(v.type==='photo'?urlOf(v.url,base):'');
 return {title:preview.title||text(v.title,180),description:preview.description||text(v.description,500),image:preview.image||image};
}
async function retrieve(target:string):Promise<LinkPreview>{
 const host=new URL(target).hostname;
 let result={title:'',description:'',image:''},endpoint='',base=target;let quote:Quote|undefined;const publication=publicationReference(target);
 try{
  const page=await safeHttp(target,{headers:{...headers,Accept:'text/html,application/xhtml+xml'},timeoutMs:5000,maxBytes:500_000,prefixOnly:true});
  base=page.url;
  if(/text\/html|application\/xhtml\+xml/i.test(page.contentType)||!page.contentType){
   const html=page.body.toString('utf8');result=extractPreview(html,base);endpoint=discoverOEmbed(html,base);
  }
 }catch{}
 if(publication||!result.image||!result.title){
  try{
   endpoint=publication?target+'/oembed':endpoint||providerOEmbed(base);
   if(endpoint){
    const response=await safeHttp(endpoint,{headers:{...headers,Accept:'application/json'},timeoutMs:4000,maxBytes:128_000,redirects:2});
    const data=JSON.parse(response.body.toString('utf8'));if(publication){quote=quoteFromOEmbed(data,target);if(!quote)throw Error('Invalid publication metadata');result=mergeOEmbed({title:'',description:'',image:''},data,response.url)}else result=mergeOEmbed(result,data,response.url);
   }
  }catch{}
 }
 if(publication&&!quote)return {url:target,host,title:host,description:'',image:''};
 const preview={url:target,host,title:result.title||host,description:result.description,image:result.image,quote};
 cache.set(target,{preview,expires:Date.now()+(quote?5*60_000:result.image?86400_000:result.title?3600_000:10*60_000)});
 return preview;
}
export async function linkPreview(raw:string):Promise<LinkPreview>{
 const url=publicURL(raw);url.hash='';const target=url.href;
 const cached=cache.get(target);if(cached&&cached.expires>Date.now())return cached.preview;
 const existing=pending.get(target);if(existing)return existing;
 const task=gate.run(()=>retrieve(target));pending.set(target,task);
 try{return await task}finally{pending.delete(target)}
}
