import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {listUserIds,userFolder} from './multi-store.js';

export type FeedKind='substack'|'mastodon'|'bluesky'|'podcast';
export type ExternalPost={id:string;title:string;url:string;publishedAt:string;firstSeen:string;kind:FeedKind};
export type ExternalSource={id:string;kind:FeedKind;url:string;canonical:string;name:string;posts:ExternalPost[];lastChecked?:string;error?:string};
type Store={version:1;sources:ExternalSource[]};
const initial=():Store=>({version:1,sources:[]});
const MAX_POSTS=100;
const checkedHosts=new Set(['public.api.bsky.app','itunes.apple.com']);
const xmlDecode=(s:string)=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(?:amp|lt|gt|quot|apos|#(\d+)|#x([a-f\d]+));/gi,(m,d,h)=>d?String.fromCodePoint(Number(d)):h?String.fromCodePoint(parseInt(h,16)):({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",} as Record<string,string>)[m]||m);
const clean=(s:string)=>xmlDecode(s.replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
const field=(xml:string,name:string)=>xmlDecode((xml.match(new RegExp('<(?:[\\w-]+:)?'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?'+name+'>','i'))||[])[1]||'').trim();
function hostValid(host:string){
 if(host.length>253||!host.includes('.')||isIP(host)||!/^([a-z0-9-]+\.)+[a-z0-9-]+$/i.test(host))throw Error('Invalid public host');
 if(/(^|\.)(localhost|local|internal|test|invalid|example|home|lan)$/i.test(host))throw Error('Private host rejected');
}
function globalIP(ip:string){
 if(isIP(ip)===6)return !/^(?:fc|fd|fe8|fe9|fea|feb|::1$|::$|::ffff:)/i.test(ip);
 const p=ip.split('.').map(Number);
 return !(p[0]===0||p[0]===10||p[0]===127||p[0]>=224||
 (p[0]===169&&p[1]===254)||(p[0]===172&&p[1]>=16&&p[1]<=31)||
 (p[0]===192&&p[1]===168)||(p[0]===100&&p[1]>=64&&p[1]<=127)||
 (p[0]===198&&p[1]>=18&&p[1]<=19));
}
async function request(url:URL):Promise<string>{
 if(url.protocol!=='https:'||url.port||url.username||url.password)throw Error('HTTPS required');
 hostValid(url.hostname);
 const addresses=await lookup(url.hostname,{all:true});
 if(!addresses.length||addresses.some(a=>!globalIP(a.address)))throw Error('Private address rejected');
 const response=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:'manual',headers:{Accept:'application/json, application/rss+xml, application/atom+xml, application/xml, text/xml','User-Agent':'SecondWatch/1.0'}});
 if(!response.ok())throw Error('Source returned HTTP '+response.status);
 if(Number(response.headers.get('content-length')||0)>2_000_000)throw Error('Feed is too large');
 const reader=response.body?.getReader();
 if(!reader)throw Error('Empty response');
 const chunks:Uint8Array[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>2_000_000)throw Error('Feed is too large');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 return Buffer.concat(chunks).toString('utf8');
}
const json=async(url:URL):Promise<any>=>JSON.parse(await request(url));
function validHttpUrl(s:string){try{const u=new URL(s);return (u.protocol==='https:'||u.protocol==='http:')&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function parseExternalUrl(input:string):Pick<ExternalSource,'kind'|'url'|'canonical'|'name'>{
 const url=new URL(input.trim());
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash)throw Error('Enter a public HTTPS URL');
 const host=url.hostname.toLowerCase();
 if(host==='bsky.app'){
  const match=url.pathname.match(/^\/profile\/([a-z0-9._:%-]+)\/?$/i);
  if(!match)throw Error('Enter a Bluesky profile URL');
  return {kind:'bluesky',url:'https://bsky.app/profile/'+match[1],canonical:match[1].toLowerCase(),name:match[1]};
 }
 if(host.endsWith('.substack.com')&&host!=='substack.com'){
  if(!/^\/(?:feed)?\/?$/.test(url.pathname))throw Error('Enter a Substack publication homepage');
  return {kind:'substack',url:'https://'+host+'/',canonical:host,name:host.slice(0,-'.substack.com'.length)};
 }
 if(host==='podcasts.apple.com'){
  const match=url.pathname.match(/\/id(\d+)(?:\/|$)/);
  if(!match)throw Error('Enter an Apple Podcasts show URL');
  return {kind:'podcast',url:url.href,canonical:'apple:'+match[1],name:'Apple Podcasts '+match[1]};
 }
 if(host==='open.spotify.com'||host==='music.amazon.com'||host==='music.amazon.it'){
  throw Error('This platform link does not expose a universal public RSS URL. Add the podcast original RSS feed instead.');
 }
 if(url.pathname.match(/^\/@([a-z0-9_.-]+)\/?$/i)&&host!=='medium.com'){
  hostValid(host);
  const username=url.pathname.match(/^\/@([a-z0-9_.-]+)\/?$/i)![1];
  return {kind:'mastodon',url:'https://'+host+'/@'+username,canonical:host+'/@'+username.toLowerCase(),name:'@'+username+'@'+host};
 }
 // Explicit RSS or Atom links to public podcast feeds. No arbitrary HTML scraping.
 if(/(?:\/feed(?:\/|$)|\.rss$|\.xml$|\/rss(?:\/|$)|\/atom(?:\/|$))/i.test(url.pathname)){
  hostValid(host);
  return {kind:'podcast',url:url.href,canonical:'rss:'+url.href,name:host};
 }
 throw Error('Use a Substack, Bluesky, Mastodon, Apple Podcasts or podcast RSS URL');
}
function parseRss(xml:string,kind:FeedKind):ExternalPost[]{
 const blocks=[...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].slice(0,MAX_POSTS);
 return blocks.map(([,tag,body])=>{
  const atomLink=(body.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i)||[])[1];
  const url=validHttpUrl(tag.toLowerCase()==='entry'?(atomLink||field(body,'link')):field(body,'link'));
  const guid=field(body,'guid')||field(body,'id')||url;
  const rawDate=field(body,'pubDate')||field(body,'published')||field(body,'updated');
  const date=Date.parse(rawDate);
  return {id:guid,title:clean(field(body,'title'))||'New episode or article',url,publishedAt:Number.isFinite(date)?new Date(date).toISOString():'',firstSeen:new Date().toISOString(),kind};
 }).filter(x=>x.id&&x.url);
}
async function load(id:string):Promise<Store>{
 try{const store=JSON.parse(await readFile(join(userFolder(id),'external-feed.json'),'utf8')) as Store;return Array.isArray(store.sources)?store:initial()}
 catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return initial();throw e}
}
async function save(id:string,data:Store){
 const path=join(userFolder(id),'external-feed.json');await mkdir(dirname(path),{recursive:true,mode:0o700});
 const tmp=path+'.'+randomUUID()+'.tmp';await writeFile(tmp,JSON.stringify(data,null,2),{mode:0o600});await rename(tmp,path);
}
const work=new Map<string,Promise<void>>();
async function serialized(id:string,fn:()=>Promise<void>){const last=work.get(id)||Promise.resolve();const next=last.catch(()=>{}).then(fn);work.set(id,next);try{await next}finally{if(work.get(id)===next)work.delete(id)}}
async function fetchPosts(source:ExternalSource):Promise<ExternalPost[]>{
 if(source.kind==='substack'){
  const feed=new URL('/feed',source.url);
  return parseRss(await request(feed),'substack');
 }
 if(source.kind==='podcast'){
  let feed=new URL(source.url);
  if(source.canonical.startsWith('apple:')){
   const lookupUrl=new URL('https://itunes.apple.com/lookup');
   lookupUrl.searchParams.set('id',source.canonical.slice(6));
   lookupUrl.searchParams.set('entity','podcast');
   const result=await json(lookupUrl);
   const rss=result.results?.find((x:any)=>x.feedUrl)?.feedUrl;
   if(typeof rss!=='string')throw Error('Apple has not supplied a public RSS feed');
   feed=new URL(rss);
  }
  return parseRss(await request(feed),'podcast');
 }
 if(source.kind==='mastodon'){
  const profile=new URL(source.url);
  const username=profile.pathname.slice(2);
  const lookupUrl=new URL('/api/v1/accounts/lookup',profile.origin);
  lookupUrl.searchParams.set('acct',username);
  const account=await json(lookupUrl);
  if(!/^\d+$/.test(String(account.id||'')))throw Error('Invalid Mastodon account');
  const statusesUrl=new URL('/api/v1/accounts/'+account.id+'/statuses',profile.origin);
  statusesUrl.searchParams.set('limit','40');statusesUrl.searchParams.set('exclude_reblogs','true');
  statusesUrl.searchParams.set('exclude_replies','true');
  const statuses=await json(statusesUrl);
  if(!Array.isArray(statuses))throw Error('Invalid Mastodon response');
  return statuses.filter((x:any)=>x.visibility==='public'&&!x.reblog&&!x.in_reply_to_id).map((x:any)=>({
   id:String(x.uri||x.id),title:clean(String(x.content||'')).slice(0,240)||'Mastodon post',
   url:validHttpUrl(String(x.url||'')),publishedAt:String(x.created_at||''),firstSeen:new Date().toISOString(),kind:'mastodon' as const
  })).filter((x:ExternalPost)=>x.id&&x.url);
 }
 const feedUrl=new URL('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed');
 feedUrl.searchParams.set('actor',source.canonical);feedUrl.searchParams.set('filter','posts_no_replies');feedUrl.searchParams.set('limit','50');
 const result=await json(feedUrl);
 if(!Array.isArray(result.feed))throw Error('Invalid Bluesky response');
 return result.feed.filter((x:any)=>!x.reason&&x.post?.record&&!x.post.record.reply).map((x:any)=>{
  const post=x.post, uri=String(post.uri||'');
  const id=uri.split('/').pop()||'';
  const did=post.author?.did||source.canonical;
  return {id:uri,title:String(post.record.text||'Bluesky post').slice(0,240),url:'https://bsky.app/profile/'+encodeURIComponent(did)+'/post/'+encodeURIComponent(id),
   publishedAt:String(post.record.createdAt||post.indexedAt||''),firstSeen:new Date().toISOString(),kind:'bluesky' as const};
 }).filter((x:ExternalPost)=>x.id&&x.url);
}
async function scanData(store:Store){
 for(const source of store.sources){
  try{
   const posts=await fetchPosts(source),prior=new Map(source.posts.map(p=>[p.id,p]));
   const now=new Date().toISOString();
   // Initial fetch establishes a baseline; only subsequent entries are marked newly detected.
   source.posts=[...posts.map(post=>({...post,firstSeen:prior.get(post.id)?.firstSeen||now})),...source.posts.filter(p=>!posts.some(q=>q.id===p.id))].slice(0,MAX_POSTS);
   source.lastChecked=now;delete source.error;
  }catch(e){source.error=e instanceof Error?e.message:String(e)}
 }
}
export async function listExternal(id:string){return load(id)}
export async function addExternal(id:string,input:string){
 const parsed=parseExternalUrl(input);
 await serialized(id,async()=>{
  const store=await load(id);
  if(store.sources.some(s=>s.kind===parsed.kind&&s.canonical===parsed.canonical))throw Error('Source already followed');
  if(store.sources.length>=100)throw Error('Maximum 100 sources per user');
  // Validate source on add: unreachable/private feeds should not be saved.
  const source:ExternalSource={id:randomUUID(),...parsed,posts:[]};
  const posts=await fetchPosts(source);
  source.posts=posts.slice(0,MAX_POSTS);source.lastChecked=new Date().toISOString();
  store.sources.push(source);await save(id,store);
 });
}
export async function removeExternal(id:string,sourceId:string){
 await serialized(id,async()=>{const store=await load(id);const before=store.sources.length;
  store.sources=store.sources.filter(s=>s.id!==sourceId);
  if(store.sources.length===before)throw Error('Source not found');await save(id,store);
 });
}
export async function scanExternal(id:string){
 await serialized(id,async()=>{const store=await load(id);if(!store.sources.length)return;await scanData(store);await save(id,store)});
}
export async function scanExternalAll(){
 for(const id of await listUserIds())try{await scanExternal(id)}catch(e){console.error('External feed scan:',e)}
}
