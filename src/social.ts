import {requirePersonalFederation,refreshPersonalSender,requireOutgoingProof,verifyOutgoingPersonal} from './personal-federation.js';
import {reactionContentDigest} from './personal-reactions.js';
import {personalContentDigest} from './personal-proof.js';
import {enforceFollow} from './personal-follows.js';
import {synchronizeRemotePersonalIdentity} from './personal-identity-sync.js';
import {publicationProofBundle,encodePublicationProof,decodePublicationProof,verifyPublicationBundle,type PublicationProofBundle} from './personal-publication-feed.js';
import {enforcePublication} from './personal-publications.js';
import type {PersonalEnvelope} from './personal-enforcement.js';
import {applyPersonalReaction,personalReactionContext} from './personal-reactions.js';
import {appendIdentityEvent,readIdentityPin,identityCheckpoint} from './personal-identity-store.js';
import {enableNewPushSource} from './web-push.js';
import {DEMO,DEMO_MAX_SOURCES,DEMO_MAX_POSTS,demoActive,requireDemoActive} from './demo.js';
import {rm as removeDemoSocialFolder} from 'node:fs/promises';
import {DEMO_FEEDS,isDemoSystemFeed} from './demo-presets.js';
import {reactionEndpoint,validReaction,summary as reactionSummary,setReaction,notifications,unread,markNotifications,deletePostInteractions} from './interactions.js';
import {peerTubeChannelFeed,peerTubeFeed,peerTubeEmbed} from './peertube.js';
import {listBookmarks,saveBookmark,deleteBookmark,type Bookmark,type BookmarkInput} from './bookmarks.js';
import {profileAge,urlBlocked,blacklistFor,federationProfileIds} from './family-store.js';
import {ageAllowed} from './age-rating.js';
import {createTimeline,timelinePage,parseCursor} from './timeline-pages.js';
import {storyItems,timelineItems} from './publication-placement.js';
import {storageReady,getRecord,putRecord,socialIds,hasSocial,readSocial,writeSocial,transaction} from './sqlite-store.js';
import {ByteLru,boundedInt,rssGate} from './performance.js';
import {withArticleImages} from './rss-article-images.js';
import {linkPreview,publicationReference,type LinkPreview} from './link-preview.js';
/**
 * ownsfera Social: multi-user microblogging + external RSS/Atom reader.
 * Personal feeds and public profile HTML are materialized on write, not generated per request.
 * All private endpoints are already gated by ownsfera's shared session in server.ts.
 */
import type {IncomingMessage,ServerResponse} from 'node:http';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,readFile,rename,writeFile,readdir,unlink} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {safeHttp,assertPublicUrl} from './safe-http.js';
import {XMLParser} from 'fast-xml-parser';
import {ROOT} from './multi-store.js';
import type {Identity} from './auth.js';
import type {AuctionFeed} from './auction-feed.js';
import {defaultAlgorithm,normalizeAlgorithm,type FeedAlgorithm} from './feed-algorithm.js';
import {validateGallery,validateStoryDesign,type StoryDesign} from './publication-design.js';
import {instanceKeys,origin,canonicalPost,commentEndpoint,authenticateEnvelope,authenticateReactionEnvelope,makeIntent,signedIntent,remoteJson,listComments,changeComments,rateLimit,type Author} from './comment-federation.js';

import {ensureProfileKey,readProfileKey,rotateProfileKey,rotateAllProfileKeys,publicKeyStatus,certifyProfileKey} from './profile-federation.js';
import {commentPolicy,effectiveCommentPolicy,enforceCommentPolicy,type CommentPolicy} from './comment-policy.js';
type Source={personalActivityId?:string;ownsfera?:boolean;customName?:boolean;slug:string;name:string;url:string;bio:string;handle:string;type:'rss'|'user'|'bluesky'};
type AdProvider={id:string;name:string}&({type:'adsense';publisherId:string;slotId:string}|{type:'affiliate';url:string;bannerText:string});
type AgeRating=13|16|18;
type Post={personalActivityId?:string;ageRating?:AgeRating;aiGenerated?:boolean;adProviderId?:string;adv?:boolean;commentPolicy?:CommentPolicy;images?:string[];storyDesign?:StoryDesign;id:string;type:'post'|'story';title:string;text:string;image:string|null;link:string|null;mediaKind?:'image'|'video'|'file';createdAt:string;updatedAt:string};
type Profile={nick:string;bio:string;link:string;displayName:string;avatar?:string};
type SocialUser={profileAdProviderId?:string;adProviders?:AdProvider[];commentPolicy?:CommentPolicy;version:1;profile:Profile;posts:Post[];sources:Source[];seen:string[];read:string[];algorithm:FeedAlgorithm};
type Item={personalProof?:PublicationProofBundle;personalProofPresent?:boolean;personalProofStatus?:'valid'|'absent';reactionsUrl?:string;embedUrl?:string;ageRating?:AgeRating;aiGenerated?:boolean;adProvider?:AdProvider;adv?:boolean;commentPolicy?:CommentPolicy;commentsUrl?:string;commentCount?:number;commentFeed?:string;images?:string[];storyDesign?:StoryDesign;id:string;title:string;description:string;image:string|null;link:string;externalUrl?:string;publishedAt:string;author?:string;type?:'post'|'story';mediaKind?:'image'|'video'|'file'};
type Feed={ownsfera?:boolean;authorProfile?:{nick:string;displayName:string;link:string;avatar?:string;followers:number;following:number};slug:string;name:string;handle:string;bio:string;url:string;type:'rss'|'user'|'bluesky';items:Item[];avatar?:string;error?:string};
const DIR=join(ROOT,'social');
const USERS=join(DIR,'users');
const PUBLIC=join(DIR,'public');
const AD_SETTINGS=join(DIR,'adsense-settings.json');
type AdSenseSettings={enabled:boolean;hostPublisherId:string;privacyUrl:string;googleCmpPublished:boolean;platformApproved:boolean};
let adSettings:AdSenseSettings={enabled:false,hostPublisherId:'',privacyUrl:'',googleCmpPublished:false,platformApproved:false};
let adSettingsQueue=Promise.resolve();
const feedParser=new XMLParser({processEntities:false,ignoreAttributes:false,attributeNamePrefix:'@_',textNodeName:'#text'});
const queues=new Map<string,Promise<void>>();
type SocialStats={followers:number;following:number;reads24h:number};
const adProfiles=new Map<string,{profile?:AdProvider;posts:Map<string,AdProvider>}>();
function indexAds(id:string,user:SocialUser){const providers=new Map((user.adProviders||[]).map(p=>[p.id,p]));const posts=new Map<string,AdProvider>();for(const p of user.posts){const provider=p.adProviderId&&providers.get(p.adProviderId);if(provider&&!p.ageRating)posts.set(p.id,provider)}const profile=user.profileAdProviderId&&!user.posts.some(p=>p.ageRating)?providers.get(user.profileAdProviderId):undefined;if(profile||posts.size)adProfiles.set(id,{profile,posts});else adProfiles.delete(id)}
const followers=new Map<string,Set<string>>();
const following=new Map<string,Set<string>>();
const reads=new Map<string,{total:number;buckets:Map<number,number>}>();
const expiration=new Map<number,Set<string>>();
let statsReady:Promise<void>|undefined;
let dirty=false;
let lastMinute=Math.floor(Date.now()/60000);
function targetIds(user:SocialUser){const ids=new Set<string>();for(const source of user.sources){if(source.type!=='user')continue;try{const u=new URL(source.url);const m=/^\/social\/u\/([a-f0-9]{40})\/$/.exec(u.pathname);if(u.origin===publicBase().origin&&m)ids.add('u_'+m[1])}catch{}}return ids}
function syncEdges(id:string,next:Set<string>){
 const prev=following.get(id)||new Set<string>();
 for(const target of prev)if(!next.has(target)){const set=followers.get(target);set?.delete(id);if(!set?.size)followers.delete(target)}
 for(const target of next)if(!prev.has(target)){let set=followers.get(target);if(!set)followers.set(target,set=new Set());set.add(id)}
 if(next.size)following.set(id,next);else following.delete(id);
}
function advanceReads(now=Math.floor(Date.now()/60000)){
 if(now<=lastMinute)return;
 const start=Math.max(lastMinute+1,now-1440);
 if(now-lastMinute>1440){reads.clear();expiration.clear();dirty=true}
 else for(let minute=start;minute<=now;minute++){const expired=minute-1440;for(const id of expiration.get(expired)||[]){const r=reads.get(id);if(!r)continue;r.total-=r.buckets.get(expired)||0;r.buckets.delete(expired);if(!r.total)reads.delete(id);dirty=true}expiration.delete(expired)}
 lastMinute=now;
}
function addRead(id:string,minute:number,count:number){
 let r=reads.get(id);if(!r)reads.set(id,r={total:0,buckets:new Map()});
 r.total+=count;r.buckets.set(minute,(r.buckets.get(minute)||0)+count);
 let set=expiration.get(minute);if(!set)expiration.set(minute,set=new Set());set.add(id);
}
export function initializeSocialStats(){
 if(!statsReady)statsReady=(async()=>{
  const savedAds=storageReady()?JSON.stringify(getRecord('settings','adsense-settings')||null):await readFile(AD_SETTINGS,'utf8').catch((e:NodeJS.ErrnoException)=>{if(e.code==='ENOENT')return '';throw e});if(savedAds&&savedAds!=='null'){try{adSettings=validateAdSettings(JSON.parse(savedAds))}catch(e){console.error('Invalid AdSense settings; advertising disabled',e)}}
  for(const name of storageReady()?socialIds().map(id=>id+'.json'):await readdir(USERS).catch((e:NodeJS.ErrnoException)=>{if(e.code==='ENOENT')return [];throw e})){const id=name.slice(0,-5);if(name.endsWith('.json')&&validId(id)){const user=await load(id);syncEdges(id,targetIds(user));indexAds(id,user)}}
  const saved=storageReady()?JSON.stringify(getRecord('settings','feed-reads')||{}):await readFile(join(DIR,'feed-reads.json'),'utf8').catch((e:NodeJS.ErrnoException)=>{if(e.code==='ENOENT')return '{}';throw e});
  lastMinute=Math.floor(Date.now()/60000);
  for(const [id,buckets] of Object.entries(JSON.parse(saved))){if(!validId(id)||!Array.isArray(buckets))continue;for(const entry of buckets){if(!Array.isArray(entry))continue;const [minute,count]=entry;if(Number.isSafeInteger(minute)&&minute>lastMinute-1440&&minute<=lastMinute&&Number.isSafeInteger(count)&&count>0)addRead(id,minute,count)}}
  let writing=false;
  setInterval(async()=>{advanceReads();if(!dirty||writing)return;writing=true;dirty=false;try{const value=Object.fromEntries([...reads].map(([id,r])=>[id,[...r.buckets]]));if(storageReady())putRecord('settings','feed-reads',value);else await atomicText(join(DIR,'feed-reads.json'),JSON.stringify(value))}catch(e){dirty=true;console.error('Feed statistics save failed',e)}finally{writing=false}},30000).unref();
 })();
 return statsReady;
}
export function recordFeedRead(id:string){if(!demoActive(id))return;advanceReads();addRead(id,lastMinute,1);dirty=true}
function socialStats(id:string):SocialStats{advanceReads();return {followers:followers.get(id)?.size||0,following:following.get(id)?.size||0,reads24h:reads.get(id)?.total||0}}

type FetchResult={ownsfera?:boolean;expires:number;checkedAt:string;items:Item[];error?:string};
const rssCache=new ByteLru<FetchResult>(boundedInt('RSS_CACHE_MB',64,4,256)*1_000_000,1000,30*60_000);
setInterval(()=>rssCache.prune(),60000).unref();
export const rssCacheStats=()=>rssCache.stats();
const rssInflight=new Map<string,Promise<FetchResult>>();
const publicBase=()=>new URL((process.env.PUBLIC_URL||'http://localhost:3000').replace(/\/$/,''));
const baseUrl=(id:string)=>new URL('/social/u/'+id.slice(2)+'/',publicBase()).href;
const clean=(v:unknown,max=5000)=>typeof v==='string'?v.trim().slice(0,max):'';
const escapeHtml=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const escapeXml=escapeHtml;
const validId=(id:string)=>/^u_[a-f0-9]{40}$/.test(id);
const validMedia=(v:unknown)=>{const s=clean(v,2048);if(!s)return null;try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)?u.href:null}catch{return null}};
async function readHttp(url:string,maxBytes=1_500_000):Promise<string>{return rssGate.run(async()=> (await safeHttp(url,{maxBytes,headers:{Accept:'application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9,*/*;q=0.2','User-Agent':'ownsfera/1.0 RSS reader'}})).body.toString('utf8'))}
const arr=(v:any):any[]=>v==null?[]:Array.isArray(v)?v:[v];
const val=(v:any):string=>v==null?'':typeof v==='object'?(typeof v['#text']==='string'?v['#text']:typeof v['@_href']==='string'?v['@_href']:''):String(v);
const htmlEntities:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',ndash:'–',mdash:'—',hellip:'…',euro:'€',laquo:'«',raquo:'»',aacute:'á',Aacute:'Á',agrave:'à',Agrave:'À',eacute:'é',Eacute:'É',egrave:'è',Egrave:'È',igrave:'ì',Igrave:'Ì',ograve:'ò',Ograve:'Ò',ugrave:'ù',Ugrave:'Ù',uuml:'ü',Uuml:'Ü',ouml:'ö',Ouml:'Ö',auml:'ä',Auml:'Ä',ccedil:'ç',Ccedil:'Ç',ntilde:'ñ',Ntilde:'Ñ',copy:'©',reg:'®',trade:'™',middot:'·',bull:'•',times:'×',divide:'÷',deg:'°',pound:'£',cent:'¢',yen:'¥'};
export function decodeHtmlEntities(value:string):string{
 // RSS text can contain HTML entities escaped twice (e.g. &amp;#8217;).
 // Decode a bounded number of passes to support both layers safely.
 let text=value;
 for(let pass=0;pass<3;pass++){
  const decoded=text.replace(/&(#(?:x[0-9a-f]+|[0-9]+)|[a-z]+);/gi,(match,entity:string)=>{
   if(entity[0]==='#'){
    const hex=entity[1]?.toLowerCase()==='x';
    const point=Number.parseInt(entity.slice(hex?2:1),hex?16:10);
    return point>0&&point<=0x10ffff&&!(point>=0xd800&&point<=0xdfff)?String.fromCodePoint(point):match;
   }
   return Object.hasOwn(htmlEntities,entity)?htmlEntities[entity]:Object.hasOwn(htmlEntities,entity.toLowerCase())?htmlEntities[entity.toLowerCase()]:match;
  });
  if(decoded===text)break;
  text=decoded;
 }
 return text;
}
const plain=(v:unknown)=>decodeHtmlEntities(String(v??'').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
/** RSS publishers often embed the lead photo in HTML instead of an enclosure. */
function feedImage(entry:any,articleUrl:string,feedUrl:string):string|null{
 const imageCandidate=(x:any):string=>val(arr(x)[0]?.['@_url']||arr(x)[0]?.['@_href']||arr(x)[0]);
 const group=arr(entry['media:group'])[0];
 const enclosure=arr(entry.enclosure).find(x=>String(x?.['@_type']||'').startsWith('image/'));
 const raw=val(enclosure?.['@_url'])||imageCandidate(entry['media:thumbnail'])||
  imageCandidate(entry['media:content'])||imageCandidate(group?.['media:thumbnail'])||
  imageCandidate(group?.['media:content'])||imageCandidate(entry['itunes:image'])||
  imageCandidate(entry['image']);
 const content=[entry['content:encoded'],entry.description,entry.summary,entry.content]
  .map(val).join(' ');
 const img=/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(content);
 const candidate=raw||img?.[1]||img?.[2]||img?.[3]||'';
 if(!candidate)return null;
 try{
  return validMedia(new URL(candidate.replaceAll('&amp;','&'),articleUrl||feedUrl).href);
 }catch{return null}
}
export function isOwnsferaFeedDocument(doc:any):boolean{
 const root=doc?.rss||doc?.feed;const channel=doc?.rss?.channel||doc?.feed;if(!root||!channel)return false;
 const namespaces=new Set(['https://ownsfera.com/ns/1','https://secondwatch.app/ns/1']);
 for(const [key,value] of Object.entries({...root,...channel})){
  if(!key.startsWith('@_xmlns:')||!namespaces.has(String(value)))continue;
  const prefix=key.slice('@_xmlns:'.length);
  const marker=channel[prefix+':profile'];
  if(marker&&typeof marker==='object'&&val(marker['@_version'])==='1'&&/^u_[a-f0-9]{40}$/.test(val(marker[prefix+':id'])))return true;
  if(String(value)==='https://secondwatch.app/ns/1')return true;
 }
 return false;
}
export function parseFeed(xml:string,feedUrl=''):Item[]{return parseFeedDocument(feedParser.parse(xml),feedUrl)}
function parseFeedDocument(doc:any,feedUrl:string):Item[]{
 const entries=[...arr(doc?.rss?.channel?.item),...arr(doc?.feed?.entry),...arr(doc?.['rdf:RDF']?.item)];
 if(!entries.length&&!doc?.rss&&!doc?.feed&&!doc?.['rdf:RDF'])throw Error('URL is not an RSS or Atom feed');
 return entries.slice(0,40).map((v:any,i)=>{
  const candidates=arr(v.link);
  const link=val(candidates.find(x=>x?.['@_rel']==='alternate')||candidates.find(x=>x?.['@_href'])||v.link)||val(v.guid)||'';
  const image=feedImage(v,validMedia(link)||'',feedUrl);
  const embedUrl=peerTubeFeed(feedUrl)?peerTubeEmbed(val(arr(v['media:embed'])[0]?.['@_url']),link)||undefined:undefined;
  const date=val(v.pubDate)||val(v.published)||val(v.updated);
  const ts=Date.parse(date);
  let reactionsUrl:string|undefined,commentsUrl:string|undefined,commentFeed:string|undefined,commentCount:number|undefined,type:Item['type'];
  try{const endpoint=commentEndpoint(link);if(val(v['secondwatch:comments'])===endpoint||new URL(feedUrl).origin===new URL(link).origin&&/^\/social\/u\/[a-f0-9]{40}\/(rss\.xml|atom\.xml)$/.test(new URL(feedUrl).pathname)){commentsUrl=endpoint;type=arr(v.category).some(c=>val(c)==='story'||c?.['@_term']==='story')?'story':'post'}}catch{}
  try{if(commentsUrl&&val(v['secondwatch:reactions'])===reactionEndpoint(link)&&new URL(feedUrl).origin===new URL(link).origin)reactionsUrl=reactionEndpoint(link)}catch{}
  const rawCount=val(v['slash:comments']||v['thr:total']);if(/^\d+$/.test(rawCount)&&Number.isSafeInteger(Number(rawCount)))commentCount=Number(rawCount);
  try{const raw=val(v['wfw:commentRss'])||val(arr(v.link).find(x=>x?.['@_rel']==='replies'&&/xml/.test(x?.['@_type']||'')));if(raw)commentFeed=validMedia(new URL(raw,feedUrl||link).href)||undefined}catch{}
  return {personalProofPresent:Object.hasOwn(v,'ownsfera:personalProof'),personalProof:decodePublicationProof(val(v['ownsfera:personalProof'])),externalUrl:commentsUrl?validMedia(val(v['secondwatch:sharedLink']))||undefined:undefined,reactionsUrl,embedUrl,ageRating:peerTubeFeed(feedUrl)&&val(v['media:rating'])==='adult'?18:([18,16,13] as const).find(age=>arr(v.category).some(c=>val(c)===age+'+'||c?.['@_term']===age+'+')),aiGenerated:arr(v.category).some(c=>val(c)==='AI Generated'||c?.['@_term']==='AI Generated'),adv:arr(v.category).some(c=>val(c)==='ADV'||c?.['@_term']==='ADV'),commentsUrl,commentCount,commentFeed,type,id:clean(val(v.guid)||val(v.id)||link||'item-'+i,400),title:plain(val(v.title)).slice(0,300)||'Untitled',description:plain(val(v.description)||val(v.summary)||val(v['content:encoded'])).slice(0,1000),image,link:validMedia(link)||'',publishedAt:Number.isFinite(ts)?new Date(ts).toISOString():new Date(0).toISOString(),author:plain(val(v['dc:creator'])||val(v.author)).slice(0,100)};
 }).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
}
function cachedExternalFeed(url:string){const cached=rssCache.get(url);if(cached)return cached;if(DEMO&&storageReady()&&isDemoSystemFeed(url)){const saved=getRecord<FetchResult>('demo-system-feed',url);if(saved){rssCache.set(url,saved);return saved}}return undefined}
async function externalItems(source:Source,background=true):Promise<FetchResult>{
 const cached=cachedExternalFeed(source.url);
 if(cached&&cached.expires>Date.now())return cached;
 const pending=rssInflight.get(source.url);if(pending)return background&&cached?cached:pending;
 const work=(async()=>{
  try{
   const xml=await readHttp(source.url);const doc=feedParser.parse(xml);const items=parseFeedDocument(doc,source.url);
   if(DEMO&&isDemoSystemFeed(source.url)&&!items.length&&cached?.items.length)throw Error('Feed temporarily returned no items');
   const data={ownsfera:isOwnsferaFeedDocument(doc),checkedAt:new Date().toISOString(),expires:Date.now()+5*60_000,items};rssCache.set(source.url,data);if(DEMO&&storageReady()&&isDemoSystemFeed(source.url)&&items.length)putRecord('demo-system-feed',source.url,data);return data;
  }catch(error){
   const data={checkedAt:new Date().toISOString(),expires:Date.now()+60_000,items:cached?.items||[],ownsfera:cached?.ownsfera,error:error instanceof Error?error.message:'RSS unavailable'};
   rssCache.set(source.url,data);return data;
  }
 })();
 rssInflight.set(source.url,work);
 void work.finally(()=>rssInflight.delete(source.url)).catch(()=>{});
 return background&&cached?cached:work;
}
function blank(identity?:Identity):SocialUser{return {version:1,profile:{nick:identity?.name||'ownsfera user',bio:'',link:'',displayName:identity?.name||'ownsfera user'},posts:[],sources:[],seen:[],read:[],algorithm:defaultAlgorithm()}}
const userPath=(id:string)=>{if(!validId(id))throw Error('Invalid user');return join(USERS,id+'.json')};
async function load(id:string,identity?:Identity):Promise<SocialUser>{
 if(DEMO&&!demoActive(id))return blank();
 try{const parsed=storageReady()?(readSocial<SocialUser>(id)||blank(identity)):JSON.parse(await readFile(userPath(id),'utf8'));return { ...blank(identity),...parsed,algorithm:normalizeAlgorithm(parsed.algorithm),read:Array.isArray(parsed.read)?parsed.read.filter((x:unknown)=>typeof x==='string').slice(-5000):[] }}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return blank(identity);throw error}
}
async function save(id:string,record:SocialUser,regeneratePublic=true,previous?:SocialUser){
 requireDemoActive(id);if(storageReady())transaction(()=>writeSocial(id,record));else{const target=userPath(id);await mkdir(dirname(target),{recursive:true,mode:0o700});
 const tmp=target+'.'+randomUUID()+'.tmp';
 await writeFile(tmp,JSON.stringify(record),{mode:0o600});await rename(tmp,target);}
 if(regeneratePublic)await generatePublicFiles(id,record,previous);
}
async function mutate<T>(id:string,identity:Identity,fn:(x:SocialUser)=>Promise<T>|T,regeneratePublic=true):Promise<T>{
 const prior=queues.get(id)||Promise.resolve();
 let release:()=>void=()=>{};
 const next=new Promise<void>(resolve=>{release=resolve});
 const queued=prior.catch(()=>{}).then(()=>next);
 queues.set(id,queued);
 await prior.catch(()=>{});
 try{
  const user=await load(id,identity);const previous=regeneratePublic?structuredClone(user):undefined;const result=await fn(user);await save(id,user,regeneratePublic,previous);syncEdges(id,targetIds(user));indexAds(id,user);return result;
 }finally{release();if(queues.get(id)===queued)queues.delete(id)}
}
// Serialize with normal profile mutations; proof and SQLite profile change commit together.
async function mutatePersonalPublication(id:string,identity:Identity,post:Post,operation:'create'|'delete',proof?:PersonalEnvelope){
 const prior=queues.get(id)||Promise.resolve();
 let release:()=>void=()=>{};
 const next=new Promise<void>(resolve=>{release=resolve});
 const queued=prior.catch(()=>{}).then(()=>next);
 queues.set(id,queued);await prior.catch(()=>{});
 try{
  if(!storageReady())throw Error('Personal signature storage unavailable');
  const user=await load(id,identity),previous=structuredClone(user);
  const target=operation==='delete'?user.posts.find(p=>p.id===post.id):post;
  if(!target)throw Error('Post not found');
  await enforcePublication(baseUrl(id),target,operation,proof,activityId=>{
   if(operation==='create'){
    if(user.posts.some(p=>p.id===target.id))throw Error('Publication already exists');
    if(target.adProviderId&&!user.adProviders?.some(p=>p.id===target.adProviderId))throw Error('Invalid advertising provider');
    if(user.posts.length>=500&&user.posts.slice(499).some(p=>p.personalActivityId))throw Error('Delete a protected publication explicitly before creating another');
    if(proof)target.personalActivityId=activityId;
    user.posts.unshift(target);user.posts=user.posts.slice(0,500);
   }else user.posts=user.posts.filter(p=>p.id!==target.id);
   writeSocial(id,user);
  });
  syncEdges(id,targetIds(user));indexAds(id,user);
  await generatePublicFiles(id,user,previous);
 }finally{release();if(queues.get(id)===queued)queues.delete(id)}
}
// Follow mutations share the profile queue with publication and legacy mutations.
async function mutatePersonalFollow(id:string,identity:Identity,source:Source,operation:'follow'|'unfollow',proof?:PersonalEnvelope){
 const prior=queues.get(id)||Promise.resolve();
 let release:()=>void=()=>{};
 const next=new Promise<void>(resolve=>{release=resolve});
 const queued=prior.catch(()=>{}).then(()=>next);
 queues.set(id,queued);await prior.catch(()=>{});
 try{
  if(!storageReady())throw Error('Personal signature storage unavailable');
  const user=await load(id,identity),existing=user.sources.find(s=>s.url===source.url);
  if(operation==='follow'&&existing)throw Error('Already following this feed');
  if(operation==='unfollow'&&!existing)throw Error('Source not found');
  const target=source.url;
  await enforceFollow(baseUrl(id),target,operation,existing?.personalActivityId??null,proof,activityId=>{
   if(operation==='follow'){
    if(user.sources.length>=100)throw Error('Too many followed sources');
    if(proof)source.personalActivityId=activityId;
    user.sources.push(source);
   }else user.sources=user.sources.filter(s=>s.url!==target);
   writeSocial(id,user);
  });
  syncEdges(id,targetIds(user));indexAds(id,user);
 }finally{release();if(queues.get(id)===queued)queues.delete(id)}
}
function postUrl(id:string,p:Post){return new URL('post/'+encodeURIComponent(p.id),baseUrl(id)).href}
function postItems(id:string,user:SocialUser):Item[]{return user.posts.map(p=>({ageRating:p.ageRating,aiGenerated:p.aiGenerated===true,adProvider:user.adProviders?.find(a=>a.id===p.adProviderId),adv:p.adv===true||!!p.adProviderId,commentsUrl:commentEndpoint(postUrl(id,p)),reactionsUrl:reactionEndpoint(postUrl(id,p)),commentPolicy:effectiveCommentPolicy(user.commentPolicy,p.commentPolicy),id:p.id,title:p.title||p.text.slice(0,90)||'Update',description:p.text,image:p.image,link:postUrl(id,p),externalUrl:p.link||undefined,publishedAt:p.createdAt,type:p.type,author:user.profile.nick,mediaKind:p.mediaKind,images:p.images,storyDesign:p.storyDesign}))}
function publicationMedia(i:Item):string{
 const media=publicationMediaContent(i);
 if(!i.adv&&!i.aiGenerated&&!i.ageRating)return media;
 const badges=(i.ageRating?'<span class="adv-label age-label">'+i.ageRating+'+</span>':'')+(i.adv?'<span class="adv-label">ADV</span>':'')+(i.aiGenerated?'<span class="adv-label ai-label">AI Generated</span>':'');
 return media&&(i.storyDesign||i.images?.length||i.image&&i.mediaKind!=='file')?'<div class="adv-media">'+media+badges+'</div>':'<div class="adv-disclosures">'+badges+'</div>'+media;
}
function publicationMediaContent(i:Item):string{
 if(i.storyDesign){const d=i.storyDesign;return '<div class="story-art" style="background:'+escapeHtml(d.background)+'">'+(i.image?(i.mediaKind==='video'?'<video controls playsinline preload="metadata" src="'+escapeHtml(i.image)+'"></video>':'<div class="story-image-overlay" style="left:'+(d.imageTransform?.x??50)+'%;top:'+(d.imageTransform?.y??50)+'%;transform:translate(-50%,-50%) rotate('+(d.imageTransform?.rotation??0)+'deg) scale('+(d.imageTransform?.scale??1)+')"><img src="'+escapeHtml(i.image)+'" alt=""></div>'):'')+d.layers.map(l=>'<span style="left:'+l.x+'%;top:'+l.y+'%;font-size:'+l.size+'cqw;color:'+escapeHtml(l.color)+'">'+escapeHtml(l.text)+'</span>').join('')+'</div>'}
 if(i.images?.length)return '<div class="photo-gallery">'+i.images.map((image,n)=>'<img loading="lazy" src="'+escapeHtml(image)+'" alt="Photo '+(n+1)+'">').join('')+'</div>';
 return (i.image?(i.mediaKind==='file'?'<p><a href="'+escapeHtml(i.image)+'">Download attachment</a></p>':i.mediaKind==='video'?'<video controls preload="metadata" src="'+escapeHtml(i.image)+'"></video>':'<img loading="lazy" src="'+escapeHtml(i.image)+'" alt="">'):'');
}
function atomDate(s:string){return new Date(s).toUTCString()}
async function atomicText(path:string,content:string){
 await mkdir(dirname(path),{recursive:true,mode:0o700});
 const tmp=path+'.'+randomUUID()+'.tmp';await writeFile(tmp,content,{mode:0o600});await rename(tmp,path);
}
const publicProfileVersion='<!-- public-profile-stories-v4 -->';
function publicProfileStories(items:Item[],nick:string,url:string):string{
 const stories=storyItems('user',items);if(!stories.length)return '';
 const feed={slug:'public',name:nick,handle:nick,bio:'',url,type:'user',items:stories.map(({id,title,description,image,link,externalUrl,publishedAt,type,mediaKind,storyDesign,adv,aiGenerated,ageRating})=>({id,title,description,image,link,externalUrl,publishedAt,type,mediaKind,storyDesign,adv,aiGenerated,ageRating}))};
 const data=JSON.stringify(feed).replace(/</g,'\\u003c');
 return '<div id="public-stories-root"><div class="sw-stories"><a href="'+escapeHtml(stories[0].link)+'">'+escapeHtml(nick)+' · Stories</a></div></div><script type="application/json" id="public-stories-data">'+data+'</script>';
}
export async function generatePublicFiles(id:string,user:SocialUser,previous?:SocialUser){
 requireDemoActive(id);const root=join(PUBLIC,id.slice(2));const origin=baseUrl(id);const title=user.profile.nick+' · ownsfera';
 const items=postItems(id,user).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)).slice(0,100);
 const proofs=new Map<string,string>();
 if(storageReady()&&process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO){
  for(const p of user.posts.filter(p=>items.some(i=>i.id===p.id)&&p.personalActivityId)){
   try{const bundle=publicationProofBundle(origin,p);if(bundle)proofs.set(p.id,encodePublicationProof(bundle))}catch(e){console.error('Personal publication proof unavailable',e)}
  }
 }
 const proofXml=(id:string)=>proofs.has(id)?'<ownsfera:personalProof>'+proofs.get(id)+'</ownsfera:personalProof>':'';
 const xml='<'+ '?xml version="1.0" encoding="UTF-8"?' +'>';
 const profileMarker='<ownsfera:profile version="1"><ownsfera:id>'+escapeXml(id)+'</ownsfera:id><ownsfera:name>'+escapeXml(user.profile.nick)+'</ownsfera:name>'+(user.profile.avatar?'<ownsfera:avatar>'+escapeXml(user.profile.avatar)+'</ownsfera:avatar>':'')+'</ownsfera:profile>';
 const rss=xml+'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:secondwatch="https://secondwatch.app/ns/1" xmlns:ownsfera="https://ownsfera.com/ns/1"><channel>'+
 profileMarker+'<title>'+escapeXml(title)+'</title><link>'+escapeXml(origin)+'</link><description>'+escapeXml(user.profile.bio||'ownsfera microblog')+'</description><language>en</language>'+
 '<atom:link href="'+escapeXml(new URL('rss.xml',origin).href)+'" rel="self" type="application/rss+xml"/>'+
 items.map(i=>'<item><guid isPermaLink="false">'+escapeXml(id+':'+i.id)+'</guid><title>'+escapeXml(i.title)+'</title><link>'+escapeXml(i.link)+'</link><pubDate>'+atomDate(i.publishedAt)+'</pubDate><description>'+escapeXml(i.description)+'</description><category>'+escapeXml(i.type||'post')+'</category>'+(i.adv?'<category>ADV</category>':'')+(i.aiGenerated?'<category>AI Generated</category>':'')+(i.ageRating?'<category>'+i.ageRating+'+</category>':'')+(i.externalUrl?'<secondwatch:sharedLink>'+escapeXml(i.externalUrl)+'</secondwatch:sharedLink>':'')+'<secondwatch:comments>'+escapeXml(i.commentsUrl)+'</secondwatch:comments><secondwatch:reactions>'+escapeXml(i.reactionsUrl)+'</secondwatch:reactions>'+(i.image?(i.mediaKind==='file'?'<enclosure url="'+escapeXml(i.image)+'" type="application/octet-stream"/>':i.mediaKind==='video'?'<enclosure url="'+escapeXml(i.image)+'" type="'+(i.image.endsWith('.webm')?'video/webm':'video/mp4')+'"/><media:content url="'+escapeXml(i.image)+'" medium="video"/>':'<media:content url="'+escapeXml(i.image)+'" medium="image"/>'):'')+(i.images||[]).slice(1).map(url=>'<media:content url="'+escapeXml(url)+'" medium="image"/>').join('')+proofXml(i.id)+'</item>').join('')+'</channel></rss>';
 const atom=xml+'<feed xmlns="http://www.w3.org/2005/Atom" xmlns:secondwatch="https://secondwatch.app/ns/1" xmlns:ownsfera="https://ownsfera.com/ns/1">'+profileMarker+'<id>'+escapeXml(origin)+'</id><title>'+escapeXml(title)+'</title><link href="'+escapeXml(origin)+'"/><link rel="self" type="application/atom+xml" href="'+escapeXml(new URL('atom.xml',origin).href)+'"/><updated>'+escapeXml(items[0]?.publishedAt||'1970-01-01T00:00:00.000Z')+'</updated>'+
 items.map(i=>'<entry><id>'+escapeXml(id+':'+i.id)+'</id><title>'+escapeXml(i.title)+'</title><link href="'+escapeXml(i.link)+'"/><updated>'+escapeXml(i.publishedAt)+'</updated><published>'+escapeXml(i.publishedAt)+'</published><summary>'+escapeXml(i.description)+'</summary>'+(i.externalUrl?'<secondwatch:sharedLink>'+escapeXml(i.externalUrl)+'</secondwatch:sharedLink>':'')+'<secondwatch:reactions>'+escapeXml(i.reactionsUrl)+'</secondwatch:reactions>'+(i.image&&(i.mediaKind==='video'||i.mediaKind==='file')?'<link rel="enclosure" type="'+(i.mediaKind==='file'?'application/octet-stream':i.image.endsWith('.webm')?'video/webm':'video/mp4')+'" href="'+escapeXml(i.image)+'"/>':'')+(i.images||[]).map(url=>'<link rel="enclosure" type="image/webp" href="'+escapeXml(url)+'"/>').join('')+'<category term="'+escapeXml(i.type||'post')+'"/>'+(i.adv?'<category term="ADV"/>':'')+(i.aiGenerated?'<category term="AI Generated"/>':'')+(i.ageRating?'<category term="'+i.ageRating+'+"/>':'')+proofXml(i.id)+'</entry>').join('')+'</feed>';
 const feedJson=JSON.stringify({version:'https://jsonfeed.org/version/1.1',title,home_page_url:origin,_ownsfera:{version:1,id,name:user.profile.nick,avatar:user.profile.avatar},feed_url:new URL('feed.json',origin).href,description:user.profile.bio,items:items.map(i=>({id:id+':'+i.id,url:i.link,title:i.title,content_text:i.description,date_published:i.publishedAt,image:i.mediaKind==='image'||!i.mediaKind?i.image||undefined:undefined,attachments:i.images?.length?i.images.map(url=>({url,mime_type:'image/webp'})):i.image&&(i.mediaKind==='video'||i.mediaKind==='file')?[{url:i.image,mime_type:i.mediaKind==='file'?'application/octet-stream':i.image.endsWith('.webm')?'video/webm':'video/mp4'}]:undefined,_ownsfera_personal_proof:proofs.get(i.id),_secondwatch_story:i.storyDesign,_secondwatch_shared_link:i.externalUrl,_secondwatch_reactions:i.reactionsUrl,tags:[i.type||'post',...(i.adv?['ADV']:[]),...(i.aiGenerated?['AI Generated']:[]),...(i.ageRating?[i.ageRating+'+']:[])]}))});
 const cards=timelineItems('user',items).map(i=>'<article class="sw-card sw-public-post"><div class="sw-entry-head"><span class="sw-avatar">'+(user.profile.avatar?'<img class="sw-feed-avatar-image" src="'+escapeHtml(user.profile.avatar)+'" alt="">':escapeHtml(user.profile.nick.slice(0,2).toUpperCase()))+'</span><div class="sw-entry-identity"><strong>'+escapeHtml(user.profile.nick)+'</strong><time class="sw-entry-date" datetime="'+escapeHtml(i.publishedAt)+'">'+escapeHtml(new Date(i.publishedAt).toLocaleDateString('en-GB'))+'</time></div></div>'+publicationMedia(i)+'<div class="sw-entry-body"><h2><a href="'+escapeHtml(i.link)+'">'+escapeHtml(i.title)+'</a></h2><p>'+escapeHtml(i.description)+'</p>'+(i.externalUrl?'<p><a href="'+escapeHtml(i.externalUrl)+'" rel="noopener noreferrer">Shared link</a></p>':'')+'<a href="'+escapeHtml(i.link)+'">Open article ↗</a></div></article>').join('');
 const css='.adv-media .age-label{top:8px;bottom:auto;left:8px;right:auto;background:#a20d21;color:white}.ai-label{left:8px;right:auto}.adv-disclosures .adv-label{position:static;display:inline-block;margin:4px}.adv-media{position:relative;width:fit-content;max-width:100%;margin:auto;line-height:0}.adv-media:has(.story-art),.adv-media:has(.photo-gallery){width:100%}.adv-label,.adv-text{background:#161616e6;color:#fff;padding:4px 8px;border-radius:4px;font:700 12px/1.3 system-ui,sans-serif;letter-spacing:.04em}.adv-label{position:absolute;bottom:8px;right:8px;z-index:2;pointer-events:none}.adv-text{display:inline-block}.adv-media:has(.story-art){max-width:400px}body{background:#f8f6fc;color:#38294c;margin:0;font:16px/1.55 system-ui,sans-serif}main{max-width:680px;margin:32px auto;padding:24px}header{background:#7446d9;color:#fff;padding:22px;border-radius:20px}a{color:#7446d9}header a{color:white}article{padding:20px 4px;border-bottom:1px solid #dfd6ed}article img,article video{max-width:100%;border-radius:14px}.meta{color:#76688b;font-size:13px}.bio{color:#eee}h1{margin:0}.photo-gallery{display:flex;overflow-x:auto;scroll-snap-type:x mandatory}.photo-gallery img{flex:0 0 100%;width:100%;object-fit:contain;scroll-snap-align:start}.story-art{position:relative;container-type:inline-size;aspect-ratio:9/16;max-width:400px;margin:auto;overflow:hidden;border-radius:14px}.story-art img,.story-art video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.story-art .story-image-overlay{position:absolute;width:100%;height:100%;transform-origin:center}.story-art .story-image-overlay img{border-radius:0}.story-art span{position:absolute;transform:translate(-50%,-50%);white-space:pre-wrap;overflow-wrap:anywhere;max-width:90%;text-align:center;font-weight:800;text-shadow:0 2px 6px #0008;pointer-events:none}.profile-avatar{width:90px;height:90px;border-radius:50%;object-fit:cover;display:block;margin:10px 0}';
 const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>'+escapeHtml(title)+'</title><link rel="alternate" type="application/rss+xml" href="rss.xml" title="RSS"><link rel="alternate" type="application/atom+xml" href="atom.xml" title="Atom"><link rel="stylesheet" href="/social.css"><style>'+css.split('body{')[0]+css.slice(css.indexOf('.photo-gallery{'))+'</style><script defer src="/i18n.js"></script><script defer src="/social-app.js"></script></head><body>'+publicProfileVersion+'<main class="sw-social-main sw-public-profile"><header class="sw-card sw-feed-profile-header"><a id="public-profile-back" href="/social">← Back to ownsfera</a><h1>'+escapeHtml(user.profile.nick)+'</h1>'+(user.profile.avatar?'<img class="profile-avatar" src="'+escapeHtml(user.profile.avatar)+'" alt="Profile photo">':'')+'<p class="bio">'+escapeHtml(user.profile.bio)+'</p><p><a href="rss.xml">RSS</a> · <a href="atom.xml">Atom</a> · <a href="feed.json">JSON Feed</a> · <a href="/social">ownsfera Feed</a></p></header>'+publicProfileStories(items,user.profile.nick,origin)+'<div class="sw-timeline">'+cards+'</div></main><script>(function(){const back=document.getElementById("public-profile-back");const query=new URLSearchParams(location.search);const profile=query.get("profile");if(profile&&/^u_[a-f0-9]{40}$/.test(profile))back.href="/social?profile="+encodeURIComponent(profile);back.addEventListener("click",function(e){if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;try{const previous=new URL(document.referrer);if(previous.origin===location.origin&&/^\\/social(?:\\/|$)/.test(previous.pathname)&&history.length>1){e.preventDefault();history.back()}}catch{}})})();</script></body></html>';
 const prior=new Map(previous?.posts.map(p=>[p.id,JSON.stringify(p)])||[]);
 const current=new Map(user.posts.map(p=>[p.id,JSON.stringify(p)]));
 const sameName=previous?.profile.nick===user.profile.nick;
 const articlePages=postItems(id,user).filter(i=>!previous||!sameName||prior.get(i.id)!==current.get(i.id)).map(i=>({
  file:join(root,'post',i.id+'.html'),
  body:'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escapeHtml(i.title)+' · '+escapeHtml(title)+'</title><link rel="alternate" type="application/rss+xml" href="'+escapeHtml(new URL('rss.xml',origin).href)+'"><style>'+css+'</style></head><body><main><header><a href="'+escapeHtml(origin)+'">← '+escapeHtml(user.profile.nick)+'</a></header><article><p class="meta">'+escapeHtml(new Date(i.publishedAt).toLocaleDateString('en-GB'))+' · '+escapeHtml(i.type)+'</p><h1>'+escapeHtml(i.title)+'</h1>'+publicationMedia(i)+'<p>'+escapeHtml(i.description)+'</p>'+(i.externalUrl?'<p><a href="'+escapeHtml(i.externalUrl)+'" rel="noopener noreferrer">Shared link</a></p>':'')+'</article></main></body></html>'
 }));
 await Promise.all([
  atomicText(join(root,'rss.xml'),rss),atomicText(join(root,'atom.xml'),atom),
  atomicText(join(root,'feed.json'),feedJson),atomicText(join(root,'index.html'),page),
  ...[]
 ]);
 for(const p of articlePages)await atomicText(p.file,p.body);
 // A deleted publication must not remain reachable through an old static permalink.
 // Retain old permalink files for still-published posts outside the RSS window.
 const active=new Set(user.posts.map(p=>p.id+'.html'));
 const postDir=join(root,'post');
 for(const name of await readdir(postDir).catch(()=>[])){
  if(/^[a-f0-9-]{36}\.html$/.test(name)&&!active.has(name))await unlink(join(postDir,name)).catch(()=>{});
 }
}
function affiliateUrl(value:unknown):string|null{try{const u=new URL(clean(value,2048));return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
function validateAdSettings(input:any):AdSenseSettings{
 const hostPublisherId=clean(input.hostPublisherId,30),privacyUrl=clean(input.privacyUrl,2048);
 if(hostPublisherId&&!/^ca-pub-\d{16}$/.test(hostPublisherId))throw Error('Invalid platform Publisher ID');
 if(privacyUrl&&!affiliateUrl(privacyUrl))throw Error('Invalid HTTPS privacy policy URL');
 for(const k of ['enabled','googleCmpPublished','platformApproved'])if(typeof input[k]!=='boolean')throw Error('Invalid AdSense setting');
 if(input.enabled&&(!hostPublisherId||!privacyUrl||!input.googleCmpPublished||!input.platformApproved))throw Error('Complete platform approval and consent setup before enabling ads');
 return {hostPublisherId,privacyUrl,enabled:input.enabled,googleCmpPublished:input.googleCmpPublished,platformApproved:input.platformApproved};
}
function adDeliveryEnabled(){return adSettings.enabled&&adSettings.platformApproved&&adSettings.googleCmpPublished&&!!adSettings.hostPublisherId&&!!adSettings.privacyUrl}
export function adSenseAdsTxt(){return adSettings.hostPublisherId?'google.com, '+adSettings.hostPublisherId.replace(/^ca-/,'')+', DIRECT, f08c47fec0942fa0\n':''}
function adMarkup(provider:AdProvider|undefined){if(!provider)return '';if(provider.type==='affiliate'){const url=affiliateUrl(provider.url);if(!url)return '';return '<aside aria-label="Advertisement" style="margin:24px 0;padding:16px;border:1px solid #dfd6ed;border-radius:12px"><small>ADV · Affiliate</small><p>'+escapeHtml(provider.bannerText)+'</p><a href="'+escapeHtml(url)+'" target="_blank" rel="sponsored noopener noreferrer">'+escapeHtml(provider.name)+' ↗</a></aside>'}if(!adDeliveryEnabled()||!/^ca-pub-\d{16}$/.test(provider.publisherId)||!/^\d{10}$/.test(provider.slotId))return '';const host=adSettings.hostPublisherId;return '<aside aria-label="Advertisement" style="margin:24px 0;text-align:center"><small>Advertisement</small><p><a href="'+escapeHtml(adSettings.privacyUrl)+'" rel="noopener noreferrer">Privacy policy</a></p><ins class="adsbygoogle" style="display:block" data-ad-client="'+provider.publisherId+'" data-ad-host="'+host+'" data-ad-slot="'+provider.slotId+'" data-ad-format="auto" data-full-width-responsive="true"></ins></aside><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+host+'" crossorigin="anonymous"></script><script>(window.adsbygoogle=window.adsbygoogle||[]).push({});</script>'}
async function publicPostComments(id:string,pid:string){
 const post=new URL('post/'+pid,baseUrl(id)).href;
 const items=await listComments(post);
 const detail='/social/post/'+id+'/'+pid;
 return '<section aria-label="Comments" style="border-top:1px solid #dfd6ed;padding:16px 0;margin-top:16px"><h2>Comments · '+items.length+'</h2>'+(items.length?items.map(c=>'<div style="border-bottom:1px solid #dfd6ed;padding:8px 0"><strong>'+escapeHtml(c.author?.name||'Anonymous')+'</strong> <small>'+escapeHtml(new Date(c.createdAt).toLocaleString('en-GB'))+'</small><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHtml(c.text)+'</p></div>').join(''):'<p>No comments yet</p>')+'<p><a href="'+escapeHtml(detail)+'">Open in ownsfera to comment</a></p></section>';
}
export async function publicFile(pathname:string):Promise<{content:Buffer,type:string}|null>{
 const match=/^\/social\/u\/([a-f0-9]{40})(?:\/(rss\.xml|atom\.xml|feed\.json|index\.html|post\/[a-f0-9-]{36})?)?\/?$/.exec(pathname);
 if(!match)return null;
 const id='u_'+match[1];const name=match[2]||'index.html';
 const file=join(PUBLIC,match[1],name.startsWith('post/')?name+'.html':name);
 try{
  let content=await readFile(file);
  if(name==='index.html'&&!content.toString('utf8').includes(publicProfileVersion)){const user=await load(id);await generatePublicFiles(id,user,user);content=await readFile(file)}
  if(name==='index.html'){const stats=socialStats(id);const controls='<p aria-label="Profile statistics">'+stats.followers+' Followers · '+stats.following+' Following · '+stats.reads24h+' Feed reads / 24h</p><p><a href="/social/follow?add='+encodeURIComponent(baseUrl(id))+'">Follow on ownsfera</a></p>';content=Buffer.from(content.toString('utf8').replace('</header>',controls+'</header>'))}

  if(name.startsWith('post/')){const canonical=new URL(name,baseUrl(id)).href;content=Buffer.from(content.toString('utf8').replace('</head>','<link rel="alternate" type="application/json+oembed" href="'+escapeHtml(canonical+'/oembed')+'"></head>'))}
  if(name==='index.html'||name.startsWith('post/')){const index=adProfiles.get(id);const provider=name==='index.html'?index?.profile:index?.posts.get(name.slice(5));const markup=adMarkup(provider);const comments=name.startsWith('post/')?await publicPostComments(id,name.slice(5)):'';if(markup||comments)content=Buffer.from(content.toString('utf8').replace('</main>',markup+comments+'</main>'))}
  const type=name==='rss.xml'?'application/rss+xml':name==='atom.xml'?'application/atom+xml':name==='feed.json'?'application/feed+json':'text/html';
  return {content,type};
 }catch(error){
  if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;
  // Repair a missing generated page from the persistent source record, never generate per normal read.
  try{const user=await load(id);if(!user.posts.length&&!user.sources.length&&user.profile.nick==='ownsfera user')return null;await generatePublicFiles(id,user);await readFile(file);return publicFile(pathname)}catch{return null}
 }
}
function send(res:ServerResponse,status:number,value:unknown){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value))}
async function body(req:IncomingMessage){
 const parts:Buffer[]=[];let n=0;
 for await(const chunk of req){n+=chunk.length;if(n>64_000)throw Error('Social request exceeds size limit');parts.push(Buffer.from(chunk))}
 return JSON.parse(Buffer.concat(parts).toString('utf8')||'{}');
}
/** Normalize native profiles and supported networks to a single source model. */
export /** Resolve Apple Podcasts links through Apple's public catalogue, without credentials. */
async function applePodcastFeed(input:string):Promise<{url:string;name:string}>{
 const u=new URL(input);
 if(u.hostname!=='podcasts.apple.com')throw Error('Not an Apple Podcasts URL');
 const match=/\/id(\d+)(?:\/|$)/.exec(u.pathname);
 if(!match)throw Error('Paste a link to an Apple Podcasts show, not an episode');
 const endpoint='https://itunes.apple.com/lookup?id='+encodeURIComponent(match[1])+'&entity=podcast';
 const data=JSON.parse(await readHttp(endpoint));
 const podcast=arr(data?.results).find((entry:any)=>entry?.kind==='podcast'&&typeof entry?.feedUrl==='string');
 if(!podcast)throw Error('This Apple Podcasts show does not expose a public RSS feed');
 const feedUrl=String(podcast.feedUrl);
 await assertPublicUrl(feedUrl);
 const feed=parseFeed(await readHttp(feedUrl),feedUrl);
 return {url:feedUrl,name:clean(podcast.collectionName,100)||new URL(feedUrl).hostname};
}
/** Resolve a Spotify show through official public oEmbed metadata and Apple's podcast directory.
 * Match full normalized titles only: a mistaken match would silently follow another podcast. */
export function spotifyMatches(showTitle:string,results:any[]):{url:string;name:string}[]{
 const normalize=(text:string)=>text.normalize('NFKC').toLocaleLowerCase().replace(/\s*(?:\|\s*podcast on spotify|[-–—]\s*spotify podcast)$/i,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const wanted=normalize(showTitle);
 if(!wanted)return [];
 const matches=new Map<string,{url:string;name:string}>();
 for(const result of results){
  if(result?.kind!=='podcast'||typeof result.feedUrl!=='string'||typeof result.collectionName!=='string')continue;
  if(normalize(result.collectionName)!==wanted)continue;
  const name=clean(result.collectionName,100);
  if(!name)continue;
  matches.set(result.feedUrl,{url:result.feedUrl,name:name+(result.artistName?' · '+clean(result.artistName,60):'')});
 }
 return [...matches.values()].slice(0,5);
}
/** Cross-directory IDs checked against published Spotify, Apple Podcasts and publisher RSS listings.
 * Resolve via Apple's API rather than maintaining a second RSS URL in the app. */
export function verifiedSpotifyAppleShow(showId:string):string|null{
 const known:Record<string,string>={
  '1oj2T9kgCk8uHTcrE8bV1B':'1648645980' // Altri Orienti — Simone Pieranni, Chora Media
 };
 return known[showId]||null;
}
async function spotifyPodcastFeeds(input:string):Promise<{url:string;name:string}[]>{
 const source=sourceFromUrl(input);
 const url=new URL(source.url);
 if(url.hostname!=='open.spotify.com'||!/^\/show\/[a-zA-Z0-9]{22}$/.test(url.pathname))throw Error('Not a Spotify podcast show URL');
 const showId=url.pathname.split('/')[2];
 const verifiedAppleId=verifiedSpotifyAppleShow(showId);
 if(verifiedAppleId){
  // Verified identity, not a title guess. Fetch the current RSS from Apple first.
  try{return [await applePodcastFeed('https://podcasts.apple.com/podcast/id'+verifiedAppleId)]}
  catch{
   // Verified publisher RSS for this specific show, independently cross-referenced
   // with the Spotify and Apple show IDs. Never accept an unverified fallback.
   const knownRss=showId==='1oj2T9kgCk8uHTcrE8bV1B'?'https://feeds.megaphone.fm/BCS4111321912':'';
   if(knownRss){
    try{
     parseFeed(await readHttp(knownRss),knownRss);
     return [{url:knownRss,name:'Altri Orienti · Simone Pieranni - Chora Media'}];
    }catch{ /* continue with the normal directory search */ }
   }
  }
 }
 const embed='https://open.spotify.com/oembed?url='+encodeURIComponent(source.url);
 let title:string;
 try{
  const metadata=JSON.parse(await readHttp(embed,250_000));
  title=clean(metadata.title,150);
 }catch{throw Error('Spotify podcast details are temporarily unavailable. Try the original podcast RSS feed.')}
 if(!title)throw Error('Spotify did not return this podcast title.');
 const endpoint='https://itunes.apple.com/search?'+new URLSearchParams({term:title,media:'podcast',entity:'podcast',limit:'25',country:'IT'}).toString();
 let results:any[];
 try{
  const response=JSON.parse(await readHttp(endpoint,800_000));
  results=arr(response.results);
 }catch{throw Error('Podcast directory is temporarily unavailable. Please try again later.')}
 const candidates=spotifyMatches(title,results);
 const available:{url:string;name:string}[]=[];
 for(const candidate of candidates){
  try{
   await assertPublicUrl(candidate.url);
   parseFeed(await readHttp(candidate.url),candidate.url);
   available.push(candidate);
  }catch{}
 }
 if(!available.length)throw Error('Could not automatically match this Spotify podcast to a public RSS feed. Try its official RSS or Apple Podcasts show link.');
 return available;
}
/** YouTube exposes a first-party Atom feed identified by UC channel ID, not @handle.
 * Resolve only public channel metadata; posts themselves are never scraped. */
const youtubeHost=(hostname:string)=>['youtube.com','www.youtube.com','m.youtube.com'].includes(hostname);
export function youtubeChannelIdFromHtml(html:string):string|null{
 const patterns=[
  /<meta\b[^>]*itemprop=["']channelId["'][^>]*content=["'](UC[A-Za-z0-9_-]{22})["']/i,
  /<meta\b[^>]*content=["'](UC[A-Za-z0-9_-]{22})["'][^>]*itemprop=["']channelId["']/i,
  /<link\b[^>]*href=["'][^"']*\/feeds\/videos\.xml\?channel_id=(UC[A-Za-z0-9_-]{22})[^"']*["']/i,
  /"externalId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"/,
  /"channelId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"/,
  /\/channel\/(UC[A-Za-z0-9_-]{22})/
 ];
 for(const pattern of patterns){const match=pattern.exec(html);if(match)return match[1]}
 return null;
}
async function youtubeChannelFeed(input:string):Promise<{url:string;name:string}>{
 const url=new URL(input);
 if(!youtubeHost(url.hostname))throw Error('Not a YouTube channel');
 const direct=url.pathname.match(/^\/channel\/(UC[A-Za-z0-9_-]{22})\/?$/)?.[1];
 let channelId=direct||'';
 if(!channelId){
  // The official channel page advertises its channelId / Atom URL in public metadata.
  const html=await readHttp(url.href,3_000_000);
  channelId=youtubeChannelIdFromHtml(html)||'';
 }
 if(!channelId)throw Error('Could not identify this YouTube channel. Try sharing its channel URL instead.');
 const feedUrl='https://www.youtube.com/feeds/videos.xml?channel_id='+channelId;
 const xml=await readHttp(feedUrl);
 parseFeed(xml,feedUrl);
 return {url:feedUrl,name:url.pathname.startsWith('/@')?decodeURIComponent(url.pathname.slice(2)):'YouTube'};
}
export function sourceFromUrl(input:unknown):Source{
 const raw=clean(input,2048),u=new URL(raw);
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port)throw Error('Use a public HTTPS feed or profile URL');
 const host=u.hostname.toLowerCase(),path=decodeURIComponent(u.pathname);
 // Common share links contain tracking parameters and may point to a single post.
 // Follow the author/publication instead of treating each shared post as a new feed.
 if(host==='open.spotify.com'){
  const show=path.match(/^\/show\/([a-zA-Z0-9]{22})\/?$/);
  if(!show)throw Error('Paste a Spotify podcast show link (open.spotify.com/show/...).');
  const showUrl='https://open.spotify.com/show/'+show[1];
  return {slug:'spotify-'+show[1],name:'Spotify podcast',handle:'Spotify',bio:'Podcast',url:showUrl,type:'rss'};
 }
 if(host==='spotify.link')throw Error('Share the full Spotify podcast link (open.spotify.com/show/...), not a short link.');
 if(['music.amazon.com','music.amazon.it','music.amazon.co.uk','music.amazon.de'].includes(host)){
  throw Error('This Amazon Music link does not expose a public podcast RSS feed. Paste the original podcast RSS instead.');
 }
 const own=publicBase();
 if(u.origin!==own.origin&&/^\/social\/u\/[a-f0-9]{40}(?:\/(?:rss\.xml|atom\.xml|index\.html)?)?\/?$/.test(path)){const profile=path.match(/^\/social\/u\/[a-f0-9]{40}/)![0];const url=new URL(profile+'/rss.xml',u.origin).href;return {slug:'rss-'+createHash('sha256').update(url).digest('hex').slice(0,14),name:u.hostname,handle:u.hostname,bio:'SecondWatch',url,type:'rss'}}
 if(u.origin===own.origin){
  const match=/^\/social\/u\/([a-f0-9]{40})(?:\/(?:rss\.xml|atom\.xml|feed\.json|index\.html)?)?\/?$/.exec(path);
  if(match){
   const id='u_'+match[1];
   return {slug:'user-'+match[1],name:'ownsfera author',handle:id,bio:'',url:baseUrl(id),type:'user'};
  }
 }
 if(youtubeHost(host)){
  if(path==='/feeds/videos.xml'&&/^UC[A-Za-z0-9_-]{22}$/.test(u.searchParams.get('channel_id')||'')){
   const feedUrl='https://www.youtube.com/feeds/videos.xml?channel_id='+u.searchParams.get('channel_id');
   return {slug:'rss-'+createHash('sha256').update(feedUrl).digest('hex').slice(0,14),name:'YouTube',handle:'YouTube',bio:'',url:feedUrl,type:'rss'};
  }
  // YouTube @handles are not RSS URLs. A shared channel URL must be resolved
  // through public channel metadata before the first-party Atom feed is followed.
  const direct=path.match(/^\/channel\/(UC[A-Za-z0-9_-]{22})\/?$/)?.[1];
  if(direct){
   const feedUrl='https://www.youtube.com/feeds/videos.xml?channel_id='+direct;
   return {slug:'rss-'+createHash('sha256').update(feedUrl).digest('hex').slice(0,14),name:'YouTube',handle:'YouTube',bio:'',url:feedUrl,type:'rss'};
  }
  if(!/^\/(?:@[A-Za-z0-9._-]+|c\/[A-Za-z0-9._-]+|user\/[A-Za-z0-9._-]+)\/?$/.test(path))throw Error('Share a YouTube channel or its @handle');
  u.protocol='https:';u.hostname='www.youtube.com';u.pathname=path.replace(/\/$/,'');u.search='';u.hash='';
  const profile=u.href,slug='rss-'+createHash('sha256').update(profile).digest('hex').slice(0,14);
  return {slug,name:path.slice(1),handle:path.slice(1),bio:'YouTube',url:profile,type:'rss'};
 }
 if(host==='podcasts.apple.com'){
  const match=/\/id(\d+)(?:\/|$)/.exec(path);
  if(!match)throw Error('Paste an Apple Podcasts show URL');
  const showUrl='https://podcasts.apple.com/podcast/id'+match[1];
  return {slug:'apple-'+match[1],name:'Apple Podcasts',handle:'Apple Podcasts',bio:'Podcast',url:showUrl,type:'rss'};
 }
 if(host==='bsky.app'){
  const match=/^\/profile\/([a-zA-Z0-9.:-]{3,260})(?:\/post\/[a-zA-Z0-9]+)?\/?$/.exec(path);
  if(!match)throw Error('Enter a public Bluesky profile or post URL');
  const actor=match[1];
  return {slug:'bluesky-'+createHash('sha256').update(actor.toLowerCase()).digest('hex').slice(0,14),name:actor,handle:actor,bio:'Bluesky',url:'https://bsky.app/profile/'+encodeURIComponent(actor),type:'bluesky'};
 }
 if(host.endsWith('.substack.com')&&(/^\/?$/.test(path)||path==='/feed'||path.startsWith('/p/')))u.pathname='/feed';
 // Mastodon native RSS follows a public account; a pasted post URL follows its author.
 if(!/^\/@[a-zA-Z0-9_.-]+\.rss\/?$/.test(path)&&/^\/@[a-zA-Z0-9_.-]+(?:\/\d+)?\/?$/.test(path))u.pathname=path.match(/^\/@[a-zA-Z0-9_.-]+/)![0]+'.rss';
 if(u.pathname!==path||host==='podcasts.apple.com'||host==='bsky.app')u.search='';
 // Ignore common referral/query trackers on recognized profile and Substack feeds.
 if(host.endsWith('.substack.com')&&u.pathname==='/feed')u.search='';
 if(/^\/@[a-zA-Z0-9_.-]+\.rss$/.test(u.pathname))u.search='';
 const url=u.href;
 const slug='rss-'+createHash('sha256').update(url).digest('hex').slice(0,14);
 return {slug,name:host,handle:host,bio:'',url,type:'rss'};
}
async function blueskyItems(source:Source,background=true):Promise<FetchResult>{
 const cached=rssCache.get(source.url);if(cached&&cached.expires>Date.now())return cached;
 const pending=rssInflight.get(source.url);if(pending)return background&&cached?cached:pending;
 const work=blueskyItemsInternal(source);rssInflight.set(source.url,work);
 void work.finally(()=>rssInflight.delete(source.url)).catch(()=>{});return background&&cached?cached:work;
}
async function blueskyItemsInternal(source:Source):Promise<FetchResult>{
 const cached=rssCache.get(source.url);
 if(cached&&cached.expires>Date.now())return cached;
 const actor=new URL(source.url).pathname.split('/')[2];
 try{
  const endpoint='https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor='+encodeURIComponent(decodeURIComponent(actor))+'&filter=posts_no_replies&limit=40';
  const data=JSON.parse(await readHttp(endpoint));
  if(!Array.isArray(data.feed))throw Error('Bluesky returned an invalid feed');
  const items:Item[]=data.feed.filter((x:any)=>!x?.reason&&!x?.post?.record?.reply&&x?.post?.record?.$type==='app.bsky.feed.post').slice(0,40).map((x:any)=>{
   const post=x.post,record=post.record||{};
   const link='https://bsky.app/profile/'+encodeURIComponent(post.author?.handle||post.author?.did||decodeURIComponent(actor))+'/post/'+encodeURIComponent(String(post.uri||'').split('/').pop()||'');
   const photo=record.embed?.images?.[0]?.fullsize||post.embed?.images?.[0]?.fullsize||post.embed?.images?.[0]?.thumb||post.embed?.media?.images?.[0]?.fullsize;
   const text=clean(record.text,5000);
   const date=Date.parse(record.createdAt||post.indexedAt||'');
   return {id:clean(post.uri,400),title:text.slice(0,140)||'Bluesky post',description:text.slice(0,1000),image:validMedia(photo),link,publishedAt:Number.isFinite(date)?new Date(date).toISOString():new Date(0).toISOString(),author:clean(post.author?.displayName||post.author?.handle,100)};
  }).sort((a:Item,b:Item)=>b.publishedAt.localeCompare(a.publishedAt));
  const result={items,checkedAt:new Date().toISOString(),expires:Date.now()+5*60_000};rssCache.set(source.url,result);return result;
 }catch(error){
  const result={items:cached?.items||[],error:error instanceof Error?error.message:'Bluesky unavailable',checkedAt:new Date().toISOString(),expires:Date.now()+60_000};
  rssCache.set(source.url,result);return result;
 }
}
/** Reuse Social Engine's RSS autodiscovery UX, but validate each URL server-side. */
async function discoverSources(input:string):Promise<{url:string;name:string}[]>{
 const source=sourceFromUrl(input);
 // La Repubblica documents its homepage RSS separately from its HTML page.
 // A news homepage is a publication to follow, even when it lacks autodiscovery
 // headers or blocks fetches of its main page.
 const site=new URL(input);
 const peerFeed=peerTubeChannelFeed(input);
 if(peerFeed){const xml=await readHttp(peerFeed);parseFeed(xml,peerFeed);return [{url:peerFeed,name:decodeURIComponent(site.pathname.split('/')[2])}];}
 if(['repubblica.it','www.repubblica.it'].includes(site.hostname.toLowerCase())&&['/','/index.html'].includes(site.pathname)){
  return [{url:'https://www.repubblica.it/rss/homepage/rss2.0.xml',name:'la Repubblica · Homepage'}];
 }
 if(new URL(input).hostname==='open.spotify.com')return spotifyPodcastFeeds(source.url);
 if(youtubeHost(new URL(input).hostname)){
  if(source.url.includes('/feeds/videos.xml?channel_id='))return [{url:source.url,name:source.name}];
  return [await youtubeChannelFeed(source.url)];
 }
 if(new URL(input).hostname==='podcasts.apple.com')return [await applePodcastFeed(source.url)];
 if(source.type==='user'||source.type==='bluesky'||source.url!==new URL(input).href){
  if(source.type==='user'){const target='u_'+new URL(source.url).pathname.split('/')[3];const other=await load(target);return [{url:source.url,name:other.profile.nick}]}
  return [{url:source.url,name:source.name}];
 }
 const page=await readHttp(input);
 try{
  parseFeed(page,input);
  return [{url:input,name:new URL(input).hostname}];
 }catch{}
 // HTML feed autodiscovery: look at <link rel="alternate" type="...rss/atom...">
 // on the supplied homepage, regardless of the ordering of its attributes.
 const links=page.match(/<link\b[^>]*>/gi)||[];
 const out=new Map<string,string>();
 function attr(tag:string,name:string):string{
  const match=new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s>]+))','i').exec(tag);
  return match?.[1]||match?.[2]||match?.[3]||'';
 }
 for(const tag of links){
  if(!attr(tag,'rel').split(/\s+/).includes('alternate'))continue;
  if(!/application\/(?:rss|atom)\+xml|application\/xml|text\/xml/i.test(attr(tag,'type')))continue;
  const href=attr(tag,'href');
  if(!href)continue;
  try{
   const url=new URL(href.replaceAll('&amp;','&'),input).href;
   await assertPublicUrl(url);
   if(out.size<12)out.set(url,clean(attr(tag,'title'),100)||new URL(url).hostname);
  }catch{}
 }
 if(!out.size){
  // Substack publications on custom domains conventionally expose /feed.
  const homepage=new URL(input);
  if(homepage.pathname==='/'||homepage.pathname===''){
   const candidate=new URL('/feed',homepage).href;
   try{
    await assertPublicUrl(candidate);
    const rss=await readHttp(candidate);
    parseFeed(rss,candidate);
    out.set(candidate,homepage.hostname);
   }catch{}
  }
 }
 if(!out.size)throw Error('No RSS or Atom feeds found on this page');
 return [...out].map(([url,name])=>({url,name}));
}
function normalizeRssSource(source:Source):Source{return source.type==='rss'?{...source,name:decodeHtmlEntities(source.name),handle:decodeHtmlEntities(source.handle),bio:decodeHtmlEntities(source.bio)}:source}
// Filter for each recipient, never cache a recipient-specific policy in the shared RSS cache.
async function personalFeedItems(items:Item[],sourceUrl:string,recipient?:string):Promise<Item[]>{
 if(process.env.PERSONAL_SIGNATURES_EXPERIMENTAL!=='1'||DEMO||!storageReady())return items;
 const receiver=recipient?readIdentityPin(baseUrl(recipient)):undefined;
 let actor:string|undefined;
 try{const u=new URL(sourceUrl);if(/^\/social\/u\/[a-f0-9]{40}\/(?:rss\.xml|atom\.xml)?$/.test(u.pathname))actor=new URL(u.pathname.replace(/(?:rss\.xml|atom\.xml)$/,''),u.origin).href}catch{}
 let pin=actor?readIdentityPin(actor):undefined;
 if(actor&&(pin||items.some(i=>i.personalProofPresent))){
  try{pin=await synchronizeRemotePersonalIdentity(actor)}catch{return []}
 }
 const result:Item[]=[];
 for(const item of items){
  const kind=item.type==='story'?'story':'post';
  const share=!!item.externalUrl||!!item.personalProof?.publication.link;
  const required=!!receiver?.state.policy.incoming[kind]||!!pin?.state.policy.outgoing[kind]||(share&&(!!receiver?.state.policy.incoming.share||!!pin?.state.policy.outgoing.share));
  if(!item.personalProofPresent&&!item.personalProof){
   if(!required)result.push({...item,personalProofStatus:'absent'});
   continue;
  }
  const bundle=item.personalProof;
  if(!bundle||!actor||!pin||!await verifyPublicationBundle(bundle,actor,item.link,pin.state))continue;
  const p=bundle.publication;
  // Do not display unsigned feed text or media as personally authenticated.
  if(p.type!==kind||typeof p.title!=='string'||typeof p.text!=='string'||p.title.length>200||p.text.length>5000)continue;
  if(p.image!==null&&validMedia(p.image)!==p.image||p.link!==null&&validMedia(p.link)!==p.link)continue;
  if(p.images?.some(image=>validMedia(image)!==image))continue;
  if(p.ageRating!==undefined&&p.ageRating!==13&&p.ageRating!==16&&p.ageRating!==18)continue;
  if(p.mediaKind!==undefined&&!['image','video','file'].includes(p.mediaKind))continue;
  let design:StoryDesign|undefined;
  try{if(p.storyDesign!==undefined)design=validateStoryDesign(p.storyDesign)}catch{continue}
  result.push({...item,title:p.title||p.text.slice(0,90)||'Update',description:p.text,image:p.image,externalUrl:p.link||undefined,images:p.images,storyDesign:design,mediaKind:p.mediaKind as Item['mediaKind'],ageRating:p.ageRating as AgeRating|undefined,adv:p.adv===true,aiGenerated:p.aiGenerated===true,personalProofStatus:'valid'});
 }
 return result;
}
async function feedsFor(user:SocialUser,id?:string):Promise<Feed[]>{
 const sources=user.sources.map(normalizeRssSource).filter(s=>!id||!urlBlocked(id,s.url));
 const unique=[...new Map(sources.map(s=>[s.url,s])).values()];
 return Promise.all(unique.map(async source=>{try{
  if(source.type==='bluesky'){
   const result=await blueskyItems(source);return {...source,...result,items:await personalFeedItems(result.items,source.url,id)};
  }
  if(source.type==='user'){
   const match=/\/social\/u\/([a-f0-9]{40})\//.exec(source.url);
   if(!match)return {...source,items:[],error:'Invalid profile'};
   const otherId='u_'+match[1];const other=await load(otherId);
   return {...source,name:source.customName&&!['ownsfera author','SecondWatch author'].includes(source.name)?source.name:other.profile.nick,handle:other.profile.nick,bio:other.profile.bio,avatar:other.profile.avatar,authorProfile:{nick:other.profile.nick,displayName:other.profile.displayName,link:other.profile.link,avatar:other.profile.avatar,followers:followers.get(otherId)?.size||0,following:following.get(otherId)?.size||0},items:await personalFeedItems(postItems(otherId,other).slice(0,40).map(item=>{const p=other.posts.find(p=>p.id===item.id);return p?.personalActivityId?{...item,personalProofPresent:true,personalProof:publicationProofBundle(baseUrl(otherId),p)}:item}),baseUrl(otherId),id),checkedAt:new Date().toISOString()};
  }
  const result=await externalItems(source);const ownsfera=result.ownsfera??source.ownsfera??false;return {...source,...result,ownsfera,items:await personalFeedItems(withArticleImages(result.items.filter(i=>!id||!urlBlocked(id,i.link,i.externalUrl))),source.url,id),...(ownsfera||result.items.some(i=>i.commentsUrl)?{type:'user' as const}:{})};
 }catch(error){return {...source,items:[],error:error instanceof Error?error.message:'Source unavailable'};}}));
}
async function existingPublication(post:string){const u=new URL(canonicalPost(post));if(u.origin!==origin())throw Error('Invalid local publication');const [, , ,owner,,pid]=u.pathname.split('/');const user=await load('u_'+owner);const publication=user.posts.find(p=>p.id===pid);if(!publication)throw Error('Post not found');return {ageRating:publication.ageRating,owner:baseUrl('u_'+owner),policy:effectiveCommentPolicy(user.commentPolicy,publication.commentPolicy)}}
async function publicationPreview(target:string):Promise<LinkPreview>{
 const ref=publicationReference(target);
 if(!ref||ref.origin!==origin())throw Error('Invalid publication');
 const user=await load(ref.owner),item=postItems(ref.owner,user).find(p=>p.id===ref.id);
 if(!item)throw Error('Post not found');
 return {url:target,host:new URL(target).hostname,title:item.title,description:item.description.slice(0,500),image:item.mediaKind==='video'||item.mediaKind==='file'?'':item.image||'',quote:{author:user.profile.nick,authorUrl:baseUrl(ref.owner),avatar:user.profile.avatar||'',publishedAt:item.publishedAt,kind:item.type||'post',ageRating:item.ageRating,adv:item.adv,aiGenerated:item.aiGenerated}};
}
export async function publicComments(req:IncomingMessage,res:ServerResponse,url:URL):Promise<boolean>{
 // Experimental identity transport. Policy enforcement is not yet enabled.
 const personalMatch=/^\/social\/u\/([a-f0-9]{40})\/personal-identity\.json$/.exec(url.pathname);
 if(personalMatch&&process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO){
  if(req.method!=='GET'){send(res,405,{error:'Method not allowed'});return true}
  try{
   rateLimit('personal-identity:'+String(req.socket.remoteAddress),60);
   const pin=readIdentityPin(baseUrl('u_'+personalMatch[1]));
   if(!pin){send(res,404,{error:'Personal identity not found'});return true}
   const after=Number(url.searchParams.get('after')||'0');
   if(!Number.isSafeInteger(after)||after<0||after>pin.state.sequence)throw Error('Invalid identity cursor');
   const events=pin.events.slice(after,after+16);
   send(res,200,{checkpoint:identityCheckpoint(pin),events,next:after+events.length});
  }catch{send(res,400,{error:'Personal identity unavailable'})}
  return true;
 }

 const embedMatch=/^\/social\/u\/([a-f0-9]{40})\/post\/([a-f0-9-]{36})\/oembed$/.exec(url.pathname);
 if(embedMatch&&req.method==='GET'){
  try{
   rateLimit('oembed:'+String(req.socket.remoteAddress),120);
   const target=new URL(url.pathname.slice(0,-7),origin()).href,preview=await publicationPreview(target),q=preview.quote!;
   // Link-type oEmbed never injects executable HTML. Restricted publications expose no preview media or text publicly.
   const restricted=!!q.ageRating;
   send(res,200,{version:'1.0',type:'link',provider_name:'ownsfera',provider_url:origin(),title:restricted?'Age-restricted publication':preview.title,description:restricted?'':preview.description,author_name:q.author,author_url:q.authorUrl,...(!restricted&&preview.image?{thumbnail_url:preview.image}:{}),_ownsfera_publication:true,_ownsfera_avatar:q.avatar,_ownsfera_published:q.publishedAt,_ownsfera_kind:q.kind,_ownsfera_age:q.ageRating,_ownsfera_adv:q.adv,_ownsfera_ai:q.aiGenerated});
  }catch{send(res,404,{error:'Post not found'})}return true
 }

 if(url.pathname==='/.well-known/secondwatch.json'&&req.method==='GET'){send(res,200,{version:1,origin:origin(),publicKey:instanceKeys().publicKey,profileKeys:true,...(!DEMO?{messaging:1,...(process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'?{personalSignatures:1}:{})}:{})});return true}
 const keyMatch=/^\/social\/u\/([a-f0-9]{40})\/federation-key\.json$/.exec(url.pathname);
 if(keyMatch&&req.method==='GET'){
  try{rateLimit('profile-key:'+String(req.socket.remoteAddress),120);const id='u_'+keyMatch[1];requireDemoActive(id);const key=readProfileKey(id);if(!key){send(res,404,{error:'Profile key not found'});return true}send(res,200,certifyProfileKey(baseUrl(id),origin(),key,instanceKeys().privateKey))}catch{send(res,400,{error:'Profile key unavailable'})}return true
 }
 const statsMatch=/^\/social\/u\/([a-f0-9]{40})\/stats$/.exec(url.pathname);
 if(statsMatch&&req.method==='GET'){send(res,200,socialStats('u_'+statsMatch[1]));return true}
 if(/^\/social\/u\/[a-f0-9]{40}\/post\/[a-f0-9-]{36}\/reactions$/.test(url.pathname)){
  try{
   const post=new URL(url.pathname.slice(0,-10),origin()).href;
   rateLimit('reaction-public:'+String(req.socket.remoteAddress),120);
   const publication=await existingPublication(post);
   if(req.method==='GET'){send(res,200,{...reactionSummary(post),disabled:!!publication.policy.reactionsDisabled});return true}
   if(req.method!=='POST'||!String(req.headers['content-type']).startsWith('application/json')){send(res,405,{error:'Method not allowed'});return true}
   const input=await body(req);
   const intent=await authenticateReactionEnvelope(input.envelope,post);
   if(DEMO&&intent.issuer===origin())requireDemoActive('u_'+new URL(intent.author.profile).pathname.split('/')[3]);
   rateLimit('reaction-author:'+intent.author.profile,40);
   const raw=intent.text.slice('ownsfera-reaction:'.length);
   if(raw!=='remove'&&!validReaction(raw))throw Error('Invalid reaction');
   const current=await existingPublication(post);
   const experimental=process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO;
   if(input.personalProof!==undefined&&!experimental)throw Error('Personal signatures unavailable');
   if(experimental)await refreshPersonalSender(intent.author.profile,input.personalProof);
   const result=experimental?await applyPersonalReaction(post,intent.author,raw==='remove'?null:raw,!!current.policy.reactionsDisabled,input.personalProof,{nonce:intent.nonce,issuer:intent.issuer,issued:intent.issued}):setReaction(post,intent.author,raw==='remove'?null:raw,!!current.policy.reactionsDisabled,intent.nonce,intent.issuer,intent.issued);
   send(res,200,{...result,disabled:!!current.policy.reactionsDisabled});
  }catch(e){send(res,400,{error:e instanceof Error?e.message:'Reactions unavailable'})}
  return true;
 }
 if(!/^\/social\/u\/[a-f0-9]{40}\/post\/[a-f0-9-]{36}\/comments$/.test(url.pathname))return false;
 res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return true}
 try{const post=new URL(url.pathname.slice(0,-9),origin()).href;rateLimit('public:'+String(req.socket.remoteAddress),120);const publication=await existingPublication(post);if(req.method==='GET'){send(res,200,{comments:await listComments(post),policy:publication.policy});return true}if(req.method!=='POST'||!String(req.headers['content-type']).startsWith('application/json')){send(res,405,{error:'Invalid comment request'});return true}const input=await body(req);if(DEMO&&!input.envelope)throw Error('Signed interaction required in demo mode');if(input.envelope){const intent=await authenticateEnvelope(input.envelope,post);if(process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO)await refreshPersonalSender(intent.author.profile,input.personalProof);rateLimit('author:'+intent.author.profile);const current=await existingPublication(post);if(intent.operation==='add')enforceCommentPolicy(current.policy,false);send(res,200,{...await changeComments(post,current.owner,intent.operation,intent.text,intent.comment,intent.author,undefined,intent,input.personalProof),policy:current.policy})}else{rateLimit('anonymous:'+String(req.socket.remoteAddress));if(input.operation!=='add'&&input.operation!=='delete')throw Error('Invalid comment request');const current=await existingPublication(post);if(input.operation==='add')enforceCommentPolicy(current.policy,true);send(res,200,{...await changeComments(post,current.owner,input.operation,input.text,input.comment,null,typeof input.token==='string'?input.token:undefined,undefined,input.personalProof),policy:current.policy})}}catch(e){send(res,400,{error:e instanceof Error?e.message:'Comments unavailable'})}return true
}
export async function handleSocial(req:IncomingMessage,res:ServerResponse,url:URL,identity:Identity,auctions:AuctionFeed[]=[],canManageAds=false):Promise<boolean>{
 if(!url.pathname.startsWith('/api/social/'))return false;
 const id=identity.id;const method=req.method||'GET';const path=url.pathname.slice('/api/social/'.length);
 if(DEMO&&/^(ad-providers|profile-ad-provider|adsense-settings)(?:\/|$)/.test(path)){send(res,403,{error:'Unavailable in demo mode'});return true}
 try{
  if(path==='personal-identity'){
   if(process.env.PERSONAL_SIGNATURES_EXPERIMENTAL!=='1'||DEMO||identity.provider==='local'||identity.profileScope){send(res,403,{error:'Personal identity unavailable'});return true}
   const actor=baseUrl(id);
   if(method==='GET'){const pin=readIdentityPin(actor);send(res,200,{state:pin?.state??null,experimental:true,enforcement:false});return true}
   if(method==='POST'){
    rateLimit('personal-identity-write:'+id,6);
    const input=await body(req);
    if(input?.event?.actor!==actor)throw Error('Personal identity actor mismatch');
    // Do not publish policy promises until all mutation paths enforce them.
    if(input.event.change?.type==='policy')throw Error('Personal signature policy enforcement not yet available');
    const pin=await appendIdentityEvent(input);
    send(res,200,{state:pin.state,experimental:true,enforcement:false});return true
   }
   send(res,405,{error:'Method not allowed'});return true
  }
  if(path==='federation/key'){
   if(DEMO){send(res,403,{error:'Unavailable in demo mode'});return true}
   if(identity.provider==='local'){send(res,403,{error:'Authenticated account required'});return true}
   if(method==='GET'){send(res,200,publicKeyStatus(ensureProfileKey(id)));return true}
   if(method==='POST'){rateLimit('key-rotation:'+id,3);send(res,200,publicKeyStatus(rotateProfileKey(id)));return true}
   send(res,405,{error:'Method not allowed'});return true
  }
  if(path==='federation/rotate-all'){
   if(DEMO){send(res,403,{error:'Unavailable in demo mode'});return true}
   if(!canManageAds){send(res,403,{error:'Instance administrator required'});return true}
   if(method!=='POST'){send(res,405,{error:'Method not allowed'});return true}
   rateLimit('key-rotation-all',2);send(res,200,{rotated:rotateAllProfileKeys([...federationProfileIds(),...socialIds()])});return true
  }
  if(path==='bookmarks'||path.startsWith('bookmarks/')){
   const allowed=(b:Bookmark)=>ageAllowed(profileAge(id),b)&&!urlBlocked(id,b.url,b.sourceUrl,b.externalUrl,b.image);
   if(method==='GET'&&path==='bookmarks'){
    const saved=listBookmarks(id),visible:Bookmark[]=[];
    for(const b of saved){
     if(!allowed(b))continue;
     if(b.kind==='post'){
      const u=new URL(b.url);const m=/^\/social\/u\/([a-f0-9]{40})\/post\/([a-f0-9-]{36})$/.exec(u.pathname);
      if(u.origin===origin()&&m){const owner='u_'+m[1],user=await load(owner);const current=postItems(owner,user).find(p=>p.id===m[2]);if(!current||!ageAllowed(profileAge(id),current)||urlBlocked(id,current.link,current.externalUrl,current.image,...(current.images||[])))continue;visible.push({...b,title:current.title,description:current.description,image:current.image,ageRating:current.ageRating,externalUrl:current.externalUrl});continue}
     }
     visible.push(b);
    }
    send(res,200,{bookmarks:visible});return true;
   }
   if(method==='DELETE'&&/^bookmarks\/[a-f0-9]{64}$/.test(path)){deleteBookmark(id,path.slice(10));send(res,200,{ok:true});return true}
   if(method==='POST'&&path==='bookmarks'){
    const input=await body(req);
    let value:BookmarkInput|undefined;
    if(input.kind==='search'){
     const feed=auctions.find(f=>f.watchId===input.watchId);
     if(feed)value={kind:'search',title:feed.name,url:feed.url,sourceUrl:feed.url,sourceName:'Vinted',feedSlug:feed.slug};
    }else if(input.kind==='post'){
     const user=await load(id,identity);
     const local=typeof input.url==='string'?validMedia(input.url):null;
     const m=local&&new URL(local).origin===origin()?/^\/social\/u\/([a-f0-9]{40})\/post\/([a-f0-9-]{36})$/.exec(new URL(local).pathname):null;
     if(m){const owner='u_'+m[1],author=await load(owner);const item=postItems(owner,author).find(i=>i.id===m[2]);if(item&&ageAllowed(profileAge(id),item)&&!urlBlocked(id,item.link,item.externalUrl,item.image,item.embedUrl,...(item.images||[])))value={kind:'post',title:item.title,url:item.link,sourceUrl:baseUrl(owner),sourceName:author.profile.nick,ageRating:item.ageRating,image:item.image,description:item.description.slice(0,1000),externalUrl:item.externalUrl,itemId:item.id}}
     else{const feeds=await feedsFor(user,id);const feed=[...feeds,...auctions].find(f=>f.slug===input.feedSlug);const item=feed?.items.flatMap(i=>('slides' in i&&Array.isArray(i.slides)?[i,...i.slides]:[i])).find(i=>i.id===input.itemId&&i.link===input.url) as Item|undefined;if(feed&&item&&validMedia(item.link)&&ageAllowed(profileAge(id),item)&&!urlBlocked(id,item.link,item.externalUrl,item.image,item.embedUrl,...(item.images||[])))value={kind:'post',title:item.title,url:item.link,sourceUrl:feed.url,sourceName:feed.name,ageRating:item.ageRating,image:item.image?.startsWith('/api/images/')?null:item.image,description:item.description.slice(0,1000),externalUrl:item.externalUrl,itemId:item.id,feedSlug:feed.slug}}
    }
    if(!value||urlBlocked(id,value.url,value.sourceUrl,value.externalUrl,value.image)){send(res,404,{error:'Content unavailable'});return true}
    send(res,201,{bookmark:saveBookmark(id,value)});return true;
   }
   send(res,405,{error:'Method not allowed'});return true;
  }
  if(path==='adsense-settings'){
   if(!canManageAds){send(res,403,{error:'Instance administrator required'});return true}
   if(method==='GET'){send(res,200,{settings:adSettings});return true}
   if(method==='PUT'){const next=validateAdSettings(await body(req));const write=adSettingsQueue.catch(()=>{}).then(async()=>{if(storageReady())putRecord('settings','adsense-settings',next);else await atomicText(AD_SETTINGS,JSON.stringify(next));adSettings=next});adSettingsQueue=write;await write;send(res,200,{settings:adSettings});return true}
  }
  if(method==='GET'&&/^publication\/u_[a-f0-9]{40}\/[a-f0-9-]{36}$/.test(path)){
   const [,owner,pid]=path.split('/');const user=await load(owner);const item=postItems(owner,user).find(p=>p.id===pid);if(!item||!ageAllowed(profileAge(id),item)||urlBlocked(id,item.link,item.externalUrl,item.image,item.embedUrl,...(item.images||[]))){send(res,404,{error:'Post not found'});return true}
   send(res,200,{item,profile:user.profile,owner,adHtml:adMarkup(adProfiles.get(owner)?.posts.get(pid))});return true
  }
  if(method==='GET'&&path==='stats'){send(res,200,socialStats(id));return true}
  if(method==='GET'&&/^profiles\/u_[a-f0-9]{40}\/stats$/.test(path)){const target=path.split('/')[1];send(res,200,{...socialStats(target),isFollowing:following.get(id)?.has(target)||false,followsYou:followers.get(id)?.has(target)||false});return true}
  if(method==='GET'&&(path==='followers'||path==='following')){
   const ids=path==='followers'?followers.get(id):following.get(id);
   const offset=Math.max(0,Number.parseInt(url.searchParams.get('offset')||'0',10)||0);
   const page=[...(ids||[])].slice(offset,offset+30);
   const profiles=await Promise.all(page.map(async target=>{const user=await load(target);return {id:target,name:user.profile.nick,avatar:user.profile.avatar,url:baseUrl(target),isFollowing:following.get(id)?.has(target)||false}}));
   send(res,200,{profiles,total:ids?.size||0});return true;
  }
  if(method==='DELETE'&&/^follow\/u_[a-f0-9]{40}$/.test(path)){const target=path.slice(7);await mutate(id,identity,user=>{user.sources=user.sources.filter(source=>!(source.type==='user'&&source.url===baseUrl(target)))},false);send(res,200,{ok:true,stats:socialStats(id),targetStats:socialStats(target)});return true}
  if(method==='GET'&&path==='notifications'){const result=notifications(id,Math.max(0,Math.min(10000,Number(url.searchParams.get('offset'))||0)));send(res,200,result);return true}
  if(method==='POST'&&path==='notifications/read'){const input=await body(req);markNotifications(id,typeof input.id==='string'?input.id:undefined);send(res,200,{unread:unread(id)});return true}
  if(method==='POST'&&path==='reactions'){
   const input=await body(req);rateLimit('reaction-local:'+id,120);
   const user=await load(id,identity),author:Author={profile:baseUrl(id),name:clean(user.profile.nick,100)||'ownsfera user'};
   const posts=input.operation==='list'?Array.isArray(input.posts)?input.posts.slice(0,40):[input.post]:[input.post];
   const result:Record<string,unknown>={};
   if(input.operation!=='list'&&input.operation!=='set')throw Error('Invalid reaction operation');
   if(input.operation==='set'&&input.value!==null&&!validReaction(input.value))throw Error('Invalid reaction');
   for(const raw of [...new Set(posts)]){
    try{
     if(typeof raw!=='string')throw Error('Invalid publication');
     const post=canonicalPost(raw),endpoint=reactionEndpoint(post),local=new URL(post).origin===origin();
     if(urlBlocked(id,post,endpoint))throw Error('Reactions unavailable');
     if(local){
      const publication=await existingPublication(post);
      if(!ageAllowed(profileAge(id),publication))throw Error('Reactions unavailable');
      const disabled=!!publication.policy.reactionsDisabled;
      const experimental=process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO;
      if(input.personalProof!==undefined&&!experimental)throw Error('Personal signatures unavailable');
      const changed=input.operation==='set'?(experimental?await applyPersonalReaction(post,author,input.value,disabled,input.personalProof):setReaction(post,author,input.value,disabled)):reactionSummary(post,author.profile);
      result[post]={...changed,disabled,...(experimental?{personalContext:personalReactionContext(post,author.profile)}:{})};
     }else{
      // Remote writes require an advertised source and the same age checks as comments.
      const source=user.sources.find(source=>rssCache.get(source.url)?.items.some(i=>i.reactionsUrl===endpoint&&ageAllowed(profileAge(id),i)));
      if(!source)throw Error('Reactions unavailable');
      if(DEMO&&input.operation==='set')throw Error('Remote interaction unavailable in demo mode');
      if(input.operation==='set'){
       // Until remote proof support is negotiated, refuse rather than silently drop personal signatures.
       const proof=input.personalProof as PersonalEnvelope|undefined;
       if(process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'){
        requireOutgoingProof(author.profile,'reaction',proof);
        if(proof!==undefined){
         await requirePersonalFederation(post);
         const a=proof.activity,recipient=post.split('/post/')[0]+'/';
         await verifyOutgoingPersonal({...a,version:1,actor:author.profile,kind:'reaction',target:post,audience:recipient,contentDigest:reactionContentDigest(input.value)},proof);
        }
       }else if(proof!==undefined)throw Error('Personal signatures unavailable');
       result[post]=await remoteJson(endpoint,{envelope:signedIntent(makeIntent(post,author,'add','ownsfera-reaction:'+(input.value??'remove'))),...(proof!==undefined?{personalProof:proof}:{})});
      }
      else result[post]=await remoteJson(endpoint);
     }
    }catch(e){if(input.operation==='set')throw e}
   }
   send(res,200,{results:result});return true
  }
  if(method==='PUT'&&path==='comment-policy'){const input=await body(req);const policy=commentPolicy(input);await mutate(id,identity,user=>{user.commentPolicy=policy},false);send(res,200,{policy});return true}
  if(method==='PUT'&&/^posts\/[a-f0-9-]{36}\/comment-policy$/.test(path)){const pid=path.split('/')[1];const policy=commentPolicy(await body(req));await mutate(id,identity,user=>{const p=user.posts.find(p=>p.id===pid);if(!p)throw Error('Post not found');p.commentPolicy=policy},false);send(res,200,{policy});return true}
  if(method==='POST'&&path==='comments'){
   const input=await body(req);const operation=input.operation;rateLimit('local:'+id,40);
   if(operation==='external'){const user=await load(id,identity);const source=user.sources.find(s=>s.slug===input.feed);const item=source&&rssCache.get(source.url)?.items.find(i=>i.id===input.item);if(!item?.commentFeed||urlBlocked(id,source?.url,item.link,item.commentFeed)||!ageAllowed(profileAge(id),item))throw Error('Comments unavailable');const comments=parseFeed(await readHttp(item.commentFeed,512000),item.commentFeed).map(i=>({id:i.id,text:i.description||i.title,createdAt:i.publishedAt,author:{name:i.author||'Anonymous'}}));send(res,200,{comments});return true}
   const post=canonicalPost(input.post);const endpoint=commentEndpoint(post);if(urlBlocked(id,post,endpoint))throw Error('Comments unavailable');const local=new URL(post).origin===origin();
   if(local&&!ageAllowed(profileAge(id),await existingPublication(post)))throw Error('Comments unavailable');
   if(!local&&profileAge(id)<18){const user=await load(id,identity);const feeds=await feedsFor(user,id);if(!feeds.some(f=>f.items.some(i=>i.commentsUrl===endpoint&&ageAllowed(profileAge(id),i))))throw Error('Comments unavailable')}
   if(operation==='list'){const result=local?{comments:await listComments(post),policy:(await existingPublication(post)).policy}:await remoteJson(endpoint);if(input.limit!==undefined){const limit=Math.max(1,Math.min(100,Number(input.limit)||30));const offset=Math.max(0,Math.floor(Number(input.offset)||0));const total=result.comments.length;send(res,200,{...result,comments:result.comments.slice(offset,offset+limit),total,hasMore:offset+limit<total})}else send(res,200,result);return true}
   if(operation!=='add'&&operation!=='delete')throw Error('Invalid comment request');const text=operation==='add'?input.text:'';if(operation==='add'&&(typeof text!=='string'||!text.trim()||text.length>2000))throw Error('Invalid comment');const comment=operation==='delete'?clean(input.comment,36):'';const user=await load(id,identity);const author:Author={profile:baseUrl(id),name:clean(user.profile.nick,100)||'ownsfera user'};const token=typeof input.token==='string'?input.token:undefined;const anonymous=!DEMO&&(input.anonymous===true||!!token);
   if(local){const publication=await existingPublication(post);if(operation==='add')enforceCommentPolicy(publication.policy,anonymous);send(res,200,{...await changeComments(post,publication.owner,operation,text,comment,anonymous?null:author,token,undefined,input.personalProof),policy:publication.policy})}else{if(DEMO)throw Error('Remote interaction unavailable in demo mode');const proof=input.personalProof as PersonalEnvelope|undefined;
   if(process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'){
    requireOutgoingProof(author.profile,'comment',proof);
    if(proof!==undefined){
     if(anonymous)throw Error('Personal signature cannot be anonymous');
     await requirePersonalFederation(post);
     const a=proof.activity,recipient=post.split('/post/')[0]+'/';
     const moderation=operation==='delete'&&author.profile===recipient;
     await verifyOutgoingPersonal({...a,version:1,actor:author.profile,kind:'comment',target:post,audience:recipient,contentDigest:personalContentDigest(Buffer.from(JSON.stringify(['ownsfera:comment:v1',operation,operation==='add'?text.trim():'',operation==='delete'?comment:'',moderation])))},proof);
    }
   }else if(proof!==undefined)throw Error('Personal signatures unavailable');
   const payload=anonymous?{operation,text,comment,token}:{envelope:signedIntent(makeIntent(post,author,operation,text,comment)),...(proof!==undefined?{personalProof:proof}:{})};send(res,200,await remoteJson(endpoint,payload))}return true;
  }
  if(method==='GET'&&path==='ad-providers'){const user=await load(id,identity);send(res,200,{providers:user.adProviders||[],profileAdProviderId:user.profileAdProviderId||null});return true}
  if(method==='PUT'&&path==='profile-ad-provider'){const input=await body(req);const target=input.providerId;if(target!==null&&typeof target!=='string')throw Error('Invalid advertising provider');await mutate(id,identity,user=>{if(target&&!user.adProviders?.some(p=>p.id===target))throw Error('Invalid advertising provider');user.profileAdProviderId=target||undefined},false);send(res,200,{ok:true});return true}
  if(method==='POST'&&path==='ad-providers'){
   const input=await body(req);const name=clean(input.name,80);
   let provider:AdProvider;
   if(!name)throw Error('Invalid advertising provider name');
   if(input.type==='affiliate'){const url=affiliateUrl(input.url),bannerText=clean(input.bannerText,300);if(!url||!bannerText)throw Error('Invalid affiliate HTTPS URL or banner text');provider={id:randomUUID(),type:'affiliate',name,url,bannerText}}
   else if(input.type==='adsense'){const publisherId=clean(input.publisherId,30),slotId=clean(input.slotId,30);if(!/^ca-pub-\d{16}$/.test(publisherId)||!/^\d{10}$/.test(slotId))throw Error('Invalid advertising provider settings');provider={id:randomUUID(),type:'adsense',name,publisherId,slotId}}
   else throw Error('Invalid advertising provider type');
   await mutate(id,identity,user=>{const list=user.adProviders||[];if(list.length>=20)throw Error('Too many advertising providers');user.adProviders=[...list,provider]},false);
   send(res,201,{provider});return true;
  }
  if(method==='DELETE'&&/^ad-providers\/[a-f0-9-]{36}$/.test(path)){
   const target=path.split('/')[1];await mutate(id,identity,user=>{user.adProviders=(user.adProviders||[]).filter(p=>p.id!==target);if(user.profileAdProviderId===target)user.profileAdProviderId=undefined},false);send(res,200,{ok:true});return true;
  }
  if(method==='GET'&&path==='timeline'){
   const scope=JSON.stringify([url.searchParams.get('feed')||'',url.searchParams.get('feeds')!=='0',url.searchParams.get('auctions')!=='0',profileAge(id),blacklistFor(id)]);
   const cursor=parseCursor(url.searchParams.get('cursor')||'');
   const result=cursor&&timelinePage<Item>(id,scope,cursor.token,cursor.offset);
   if(!result){send(res,409,{error:'Timeline expired',reset:true});return true}send(res,200,result);return true;
  }
  if(method==='GET'&&path==='state'){
   // An account's first visit creates its publicly subscribable, static RSS/Atom profile.
   if(storageReady()){if(!hasSocial(id))await mutate(id,identity,()=>{});}else try{await readFile(userPath(id))}catch(error){
    if((error as NodeJS.ErrnoException).code==='ENOENT')await mutate(id,identity,()=>{});
    else throw error;
   }
   const user=await load(id,identity);const feeds=await feedsFor(user,id);
   const resolvedSources=user.sources.map(normalizeRssSource).map(source=>{const feed=feeds.find(f=>f.slug===source.slug);return {...source,ownsfera:source.type==='user'||(feed?.ownsfera??source.ownsfera??false),...(source.type==='user'&&feed&&!feed.error?{name:feed.name,handle:feed.handle,bio:feed.bio}:{})}});
   const classified=resolvedSources.filter(source=>source.type==='rss'&&source.ownsfera!==user.sources.find(old=>old.slug===source.slug)?.ownsfera&&feeds.some(feed=>feed.slug===source.slug&&!feed.error&&feed.ownsfera!==undefined));
   if(classified.length)await mutate(id,identity,current=>{for(const source of classified){const saved=current.sources.find(old=>old.slug===source.slug&&old.url===source.url);if(saved)saved.ownsfera=source.ownsfera}},false);
   const personal:Feed={slug:'me',name:user.profile.nick,handle:user.profile.nick,bio:user.profile.bio,avatar:user.profile.avatar,url:baseUrl(id),type:'user',items:postItems(id,user)};
   const age=profileAge(id);const all=[personal,...feeds,...auctions].filter(f=>!urlBlocked(id,f.url)).map(f=>({...f,items:f.items.filter(raw=>{const item:Item=raw;return ageAllowed(age,item)&&!urlBlocked(id,item.link,item.externalUrl,item.image,item.embedUrl,...(item.images||[]))})}));
   if(storageReady()&&url.searchParams.get('paged')==='1'){
    const slug=url.searchParams.get('feed')||'',showFeeds=url.searchParams.get('feeds')!=='0',showAuctions=url.searchParams.get('auctions')!=='0';
    const scope=JSON.stringify([slug,showFeeds,showAuctions,age,blacklistFor(id)]);
    const selected=all.filter(f=>(!slug||f.slug===slug)&&(f.type==='auction'?showAuctions:showFeeds));
    const entries=selected.flatMap(f=>timelineItems<Item>(f.type,f.items).map(item=>({feed:{slug:f.slug},item})));
    const checking=url.searchParams.get('updates')==='1';
    const token=checking?'':createTimeline(id,scope,entries,user.algorithm,user.read);
    const page=checking?{items:[],cursor:null,token:'',total:entries.length}:timelinePage<Item>(id,scope,token,0)!;
    const preview=all.map(f=>({...f,items:f.type==='auction'?f.items:storyItems(f.type,f.items)}));
    send(res,200,{updateKeys:entries.map(({feed,item})=>({key:feed.slug+':'+item.id,at:item.publishedAt})),notificationUnread:unread(id),adProviders:user.adProviders||[],profileAdProviderId:user.profileAdProviderId||null,adsEnabled:adDeliveryEnabled(),canManageAds,stats:socialStats(id),commentPolicy:commentPolicy(user.commentPolicy),profile:user.profile,posts:user.posts.filter(post=>ageAllowed(age,post)&&!urlBlocked(id,post.link,post.image,...(post.images||[]))),sources:resolvedSources,seen:user.seen,read:user.read,algorithm:user.algorithm,publicUrl:baseUrl(id),feeds:preview,timeline:page.items,timelinePage:{cursor:page.cursor,token:page.token,total:page.total}});return true;
   }
   send(res,200,{notificationUnread:unread(id),adProviders:user.adProviders||[],profileAdProviderId:user.profileAdProviderId||null,adsEnabled:adDeliveryEnabled(),canManageAds,stats:socialStats(id),commentPolicy:commentPolicy(user.commentPolicy),profile:user.profile,posts:user.posts.filter(post=>ageAllowed(age,post)&&!urlBlocked(id,post.link,post.image,...(post.images||[]))),sources:resolvedSources,seen:user.seen,read:user.read,algorithm:user.algorithm,publicUrl:baseUrl(id),feeds:all,timeline:url.searchParams.get('compact')==='1'?[]:all.flatMap(f=>f.items.map(item=>({feedSlug:f.slug,item}))).sort((a,b)=>b.item.publishedAt.localeCompare(a.item.publishedAt)||a.feedSlug.localeCompare(b.feedSlug)||a.item.id.localeCompare(b.item.id))});return true;
  }
  if(method==='PUT'&&path==='algorithm'){
   const input=await body(req);
   if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid algorithm settings');
   const algorithm=normalizeAlgorithm(input);
   await mutate(id,identity,user=>{user.algorithm=algorithm},false);
   send(res,200,{algorithm});return true;
  }
  if(method==='POST'&&path==='read'){
   const input=await body(req);
   const keys=(Array.isArray(input.ids)?input.ids:[input.id]).map((v:unknown)=>clean(v,500));
   if(!keys.length||keys.length>100||keys.some((key:string)=>!key||!key.includes(':'))||typeof input.read!=='boolean')throw Error('Invalid read state');
   await mutate(id,identity,user=>{const values=new Set(user.read);for(const key of keys){if(input.read)values.add(key);else values.delete(key)}user.read=[...values].slice(-5000)},false);
   send(res,200,{ok:true});return true;
  }
  if(method==='PUT'&&path==='profile'){
   const input=await body(req);
   if(input.avatar!==undefined&&input.avatar!==null&&input.avatar!==''){
    const avatar=validMedia(input.avatar);
    if(!avatar||new URL(avatar).origin!==publicBase().origin||!/^\/social\/media\/[a-f0-9]{40}\/[a-f0-9]{64}\.webp$/.test(new URL(avatar).pathname)||!new URL(avatar).pathname.startsWith('/social/media/'+id.slice(2)+'/'))throw Error('Invalid profile photo');
   }
   const profile=await mutate(id,identity,user=>{
    const nick=clean(input.nick,60);if(!nick)throw Error('Nickname is required');
    user.profile={nick,bio:clean(input.bio,500),displayName:clean(input.displayName,100)||nick,link:validMedia(input.link)||'',avatar:input.avatar===null?'':(validMedia(input.avatar)||user.profile.avatar||'')};
    return user.profile;
   });send(res,200,{profile});return true;
  }
  if(method==='POST'&&path==='posts'){
   const input=await body(req);const type=input.type==='story'?'story':'post';
   const text=clean(input.text,5000),title=clean(input.title,200);
   const images=input.images===undefined?undefined:validateGallery(input.images,id,publicBase().origin);
   const storyDesign=input.storyDesign===undefined?undefined:validateStoryDesign(input.storyDesign);
   if(type==='story'&&images&&images.length>1)throw Error('A story supports one image or video');
   if(type==='post'&&storyDesign)throw Error('Invalid story design for post');
   if(type==='story'&&input.mediaKind==='file')throw Error('Invalid story attachment');
   if(images&&input.mediaKind&&input.mediaKind!=='image')throw Error('Invalid gallery media type');
   const image=images?.[0]||validMedia(input.image);
   for(const value of [image,...(images||[])])if(value){const u=new URL(value);if(u.origin===publicBase().origin&&u.pathname.startsWith('/social/media/')&&!u.pathname.startsWith('/social/media/'+id.slice(2)+'/'))throw Error('Invalid media owner')}
   if(!text&&!title&&!image&&!validMedia(input.link)&&!storyDesign?.layers.length)throw Error('Post cannot be empty');
   if(input.adv!==undefined&&typeof input.adv!=='boolean')throw Error('Invalid ADV flag');
   if(input.aiGenerated!==undefined&&typeof input.aiGenerated!=='boolean')throw Error('Invalid AI Generated flag');
   if(input.adProviderId!==undefined&&input.adProviderId!==null&&typeof input.adProviderId!=='string')throw Error('Invalid advertising provider');
   const adProviderId=clean(input.adProviderId,36)||undefined;
   if(input.ageRating!==undefined&&input.ageRating!==null&&![13,16,18].includes(input.ageRating))throw Error('Invalid age rating');
   const post:Post={ageRating:input.ageRating??undefined,aiGenerated:input.aiGenerated===true,adProviderId,adv:input.adv===true||!!adProviderId,id:input.personalProof!==undefined&&process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO&&typeof input.publicationId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(input.publicationId)?input.publicationId:randomUUID(),type,title,text,image,link:validMedia(input.link),mediaKind:input.mediaKind==='video'?'video':input.mediaKind==='file'?'file':'image',images,storyDesign,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
   const experimental=process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO;
   if(input.personalProof!==undefined&&!experimental)throw Error('Personal signatures unavailable');
   if(experimental)await mutatePersonalPublication(id,identity,post,'create',input.personalProof);
   else await mutate(id,identity,user=>{if(adProviderId&&!user.adProviders?.some(p=>p.id===adProviderId))throw Error('Invalid advertising provider');if(DEMO&&user.posts.length>=DEMO_MAX_POSTS)throw Error('Too many demo posts and stories');if(user.posts.length>=500&&user.posts.slice(499).some(p=>p.personalActivityId))throw Error('Personal signature required');user.posts.unshift(post);user.posts=user.posts.slice(0,500);});
   send(res,201,{post});return true;
  }
  if(method==='DELETE'&&path.startsWith('posts/')){
   const pid=path.slice(6);
   const experimental=process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO;
   if(experimental){
    const input=await body(req),post=(await load(id,identity)).posts.find(p=>p.id===pid);
    if(!post)throw Error('Post not found');
    await mutatePersonalPublication(id,identity,post,'delete',input.personalProof);
   }else await mutate(id,identity,user=>{const post=user.posts.find(p=>p.id===pid);if(!post)throw Error('Post not found');if(post.personalActivityId)throw Error('Personal signature required');user.posts=user.posts.filter(p=>p.id!==pid)});
   deletePostInteractions(baseUrl(id)+'post/'+pid);
   send(res,200,{ok:true});return true;
  }
  if(method==='POST'&&path==='preview'){
   const input=await body(req);
   const target=clean(input.url,2048);
   if(urlBlocked(id,target))throw Error('URL blocked by blacklist');
   const ref=publicationReference(target);
   // A chat link from a family member must not bypass a minor's content policy.
   if(input.chat===true&&profileAge(id)<18&&ref?.origin!==origin()){send(res,404,{error:'Preview unavailable'});return true}
   const preview=ref?.origin===origin()?await publicationPreview(target):await linkPreview(target);
   if(ref&&!preview.quote||preview.quote&&!ageAllowed(profileAge(id),preview.quote)||urlBlocked(id,preview.quote?.authorUrl,preview.image)){send(res,404,{error:'Preview unavailable'});return true}
   send(res,200,{...preview,quote:preview.quote?{...preview.quote,avatar:urlBlocked(id,preview.quote.avatar)?'':preview.quote.avatar}:undefined});return true;
  }
  if(method==='POST'&&path==='discover'){
   const input=await body(req);
   const target=clean(input.url,2048);
   const normalized=sourceFromUrl(target);if(urlBlocked(id,normalized.url))throw Error('URL blocked by blacklist');
   if(normalized.type==='rss')await assertPublicUrl(normalized.url);
   const candidates=await discoverSources(target);
   send(res,200,{candidates:candidates.filter(c=>!urlBlocked(id,c.url))});return true;
  }
  if(method==='POST'&&path==='sources'){
   const input=await body(req);const source=sourceFromUrl(input.url);if(urlBlocked(id,input.url,source.url))throw Error('URL blocked by blacklist');
   if(source.type==='user'){
    const target='u_'+source.url.match(/\/social\/u\/([a-f0-9]{40})\//)![1];
    if(target===id)throw Error('Cannot follow your own profile');
    const other=await load(target);
    if(!other.posts.length&&other.profile.nick==='ownsfera user')throw Error('Profile not found');
    source.name=other.profile.nick;source.handle=other.profile.nick;source.bio=other.profile.bio;
   }else if(source.type==='bluesky'){
    const feed=await blueskyItems(source,false);if(feed.error)throw Error(feed.error);
   }else{
    await assertPublicUrl(source.url);
    const fetchResult=await externalItems(source,false);if(fetchResult.error)throw Error(fetchResult.error);source.ownsfera=!!fetchResult.ownsfera;
   }
   const requestedName=clean(input.name,100);const customName=requestedName&&!(source.type==='user'&&(['ownsfera author','SecondWatch author'].includes(requestedName)||requestedName===source.name));source.customName=Boolean(customName);source.name=customName?requestedName:source.name;source.handle=source.type==='user'?source.handle:source.name;source.bio=clean(input.bio,500)||source.bio;
   Object.assign(source,normalizeRssSource(source));
   const experimental=process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO;
   if(input.personalProof!==undefined&&!experimental)throw Error('Personal signatures unavailable');
   if(experimental)await mutatePersonalFollow(id,identity,source,'follow',input.personalProof);
   else await mutate(id,identity,user=>{if(user.sources.some(s=>s.url===source.url))throw Error('Already following this feed');user.sources.push(source);if(user.sources.length>(DEMO?DEMO_MAX_SOURCES:100))throw Error('Too many followed sources')},false);
   enableNewPushSource(id,'source:'+source.slug);send(res,201,{source});return true;
  }
  if(method==='POST'&&path==='follow'){
   const input=await body(req);const target=clean(input.userId,42);
   if(!validId(target)||target===id||urlBlocked(id,baseUrl(target)))throw Error('Invalid profile');
   const other=await load(target);if(!other.posts.length&&other.profile.nick==='ownsfera user')throw Error('Profile not found');
   const source:Source={slug:'user-'+target.slice(2),name:other.profile.nick,handle:other.profile.nick,bio:other.profile.bio,url:baseUrl(target),type:'user'};
   let added=false;
   const experimental=process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO;
   if(input.personalProof!==undefined&&!experimental)throw Error('Personal signatures unavailable');
   if(experimental){await mutatePersonalFollow(id,identity,source,'follow',input.personalProof);added=true}
   else await mutate(id,identity,user=>{if(user.sources.some(s=>s.url===source.url))return;if(user.sources.length>=(DEMO?DEMO_MAX_SOURCES:100))throw Error('Too many followed sources');user.sources.push(source);added=true},false);if(added)enableNewPushSource(id,'source:'+source.slug);
   send(res,201,{source,stats:socialStats(id),targetStats:socialStats(target)});return true;
  }
  if(method==='PATCH'&&/^sources\/[^/]+$/.test(path)){
   const input=await body(req);if(typeof input.name!=='string'||!input.name.trim()||input.name.trim().length>100)throw Error('Invalid source name');
   const slug=path.slice(8);await mutate(id,identity,user=>{const source=user.sources.find(s=>s.slug===slug);if(!source)throw Error('Source not found');source.name=input.name.trim();source.customName=true;},false);
   send(res,200,{ok:true});return true;
  }
  if(method==='DELETE'&&path.startsWith('sources/')){
   const slug=path.slice(8);
   if(process.env.PERSONAL_SIGNATURES_EXPERIMENTAL==='1'&&!DEMO){
    const input=await body(req),source=(await load(id,identity)).sources.find(s=>s.slug===slug);
    if(source)await mutatePersonalFollow(id,identity,source,'unfollow',input.personalProof);
   }else await mutate(id,identity,user=>{if(user.sources.some(s=>s.slug===slug&&s.personalActivityId))throw Error('Personal signature required');user.sources=user.sources.filter(s=>s.slug!==slug)},false);
   send(res,200,{ok:true});return true;
  }
  if(method==='POST'&&path==='seen'){
   const input=await body(req);
   const keys=(Array.isArray(input.ids)?input.ids:[input.id]).map((v:unknown)=>clean(v,500));
   if(!keys.length||keys.length>1000||keys.some((key:string)=>!key||!key.includes(':')))throw Error('Invalid story seen state');
   await mutate(id,identity,user=>{user.seen=[...new Set([...user.seen,...keys])].slice(-20000)},false);
   send(res,200,{ok:true});return true;
  }
  send(res,404,{error:'Social endpoint not found'});return true;
 }catch(error){const message=error instanceof Error?error.message:'Social request failed';send(res,/invalid|empty|required|already|not found|url|feed|source|private|too many|exceeds|unavailable/i.test(message)?400:500,{error:message});return true}
}

export async function managedSources(id:string){return (await load(id)).sources.map(s=>({id:s.slug,name:s.name,url:s.url,kind:'feed' as const}))}
export async function removeManagedSource(id:string,slug:string){await mutate(id,{id,name:'Family member',provider:'passkey'},user=>{if(user.sources.some(s=>s.slug===slug&&s.personalActivityId))throw Error('Personal signature required');user.sources=user.sources.filter(s=>s.slug!==slug)},false)}

export async function pushSourceFeeds(owner:string,enabled:Set<string>){const user=await load(owner);const sources=user.sources.filter(s=>enabled.has('source:'+s.slug));const feeds=await feedsFor({...user,sources},owner);return feeds.map(f=>({key:'source:'+f.slug,name:f.name,error:f.error,ids:f.items.filter(i=>ageAllowed(profileAge(owner),i)&&!urlBlocked(owner,i.link,i.externalUrl,i.image,...(i.images||[]))).map(i=>i.id)}))}
export async function pushSourceKeys(owner:string){return (await load(owner)).sources.map(s=>'source:'+s.slug)}

export async function seedDemoSocial(identity:Identity){if(hasSocial(identity.id))return;const user=blank(identity);user.sources=DEMO_FEEDS.map(f=>({...f,customName:true,bio:'',handle:'',type:'rss'}));await save(identity.id,user,false)}

export async function purgeDemoSocial(id:string){await queues.get(id)?.catch(()=>{});syncEdges(id,new Set());for(const follower of followers.get(id)||[]){following.get(follower)?.delete(id)}followers.delete(id);adProfiles.delete(id);reads.delete(id);for(const set of expiration.values())set.delete(id);dirty=true;const saved=getRecord<Record<string,unknown>>('settings','feed-reads');if(saved&&Object.hasOwn(saved,id)){delete saved[id];putRecord('settings','feed-reads',saved)}await removeDemoSocialFolder(join(PUBLIC,id.slice(2)),{recursive:true,force:true});await removeDemoSocialFolder(userPath(id),{force:true})}

let warmingDemoFeeds=false;
export async function refreshDemoSystemFeeds(){if(!DEMO||warmingDemoFeeds)return;warmingDemoFeeds=true;try{await Promise.allSettled(DEMO_FEEDS.map(f=>externalItems({...f,customName:true,bio:'',handle:'',type:'rss'},false)))}finally{warmingDemoFeeds=false}}
