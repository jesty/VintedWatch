import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {Identity} from '../../auth.js';
import {ROOT} from '../../multi-store.js';
import {storageReady,getRecord,putRecord} from '../../sqlite-store.js';
import {atomicText} from '../../infrastructure/atomic-text.js';
import {clean} from '../feed/parser.js';
import {escapeHtml} from '../publications/render.js';
import {load} from '../profiles/repository.js';
import type {AdProvider,SocialUser} from '../feed/types.js';
import {send,body} from '../../server/social-http.js';

const AD_SETTINGS=join(ROOT,'social','adsense-settings.json');
type AdSenseSettings={enabled:boolean;hostPublisherId:string;privacyUrl:string;googleCmpPublished:boolean;platformApproved:boolean};
let adSettings:AdSenseSettings={enabled:false,hostPublisherId:'',privacyUrl:'',googleCmpPublished:false,platformApproved:false};
let adSettingsQueue=Promise.resolve();
const adProfiles=new Map<string,{profile?:AdProvider;posts:Map<string,AdProvider>}>();
export function indexAds(id:string,user:SocialUser){const providers=new Map((user.adProviders||[]).map(p=>[p.id,p]));const posts=new Map<string,AdProvider>();for(const p of user.posts){const provider=p.adProviderId&&providers.get(p.adProviderId);if(provider&&!p.ageRating)posts.set(p.id,provider)}const profile=user.profileAdProviderId&&!user.posts.some(p=>p.ageRating)?providers.get(user.profileAdProviderId):undefined;if(profile||posts.size)adProfiles.set(id,{profile,posts});else adProfiles.delete(id)}
export function affiliateUrl(value:unknown):string|null{try{const u=new URL(clean(value,2048));return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
export function validateAdSettings(input:any):AdSenseSettings{
 const hostPublisherId=clean(input.hostPublisherId,30),privacyUrl=clean(input.privacyUrl,2048);
 if(hostPublisherId&&!/^ca-pub-\d{16}$/.test(hostPublisherId))throw Error('Invalid platform Publisher ID');
 if(privacyUrl&&!affiliateUrl(privacyUrl))throw Error('Invalid HTTPS privacy policy URL');
 for(const k of ['enabled','googleCmpPublished','platformApproved'])if(typeof input[k]!=='boolean')throw Error('Invalid AdSense setting');
 if(input.enabled&&(!hostPublisherId||!privacyUrl||!input.googleCmpPublished||!input.platformApproved))throw Error('Complete platform approval and consent setup before enabling ads');
 return {hostPublisherId,privacyUrl,enabled:input.enabled,googleCmpPublished:input.googleCmpPublished,platformApproved:input.platformApproved};
}
export function adDeliveryEnabled(){return adSettings.enabled&&adSettings.platformApproved&&adSettings.googleCmpPublished&&!!adSettings.hostPublisherId&&!!adSettings.privacyUrl}
export function adSenseAdsTxt(){return adSettings.hostPublisherId?'google.com, '+adSettings.hostPublisherId.replace(/^ca-/,'')+', DIRECT, f08c47fec0942fa0\n':''}
function adMarkup(provider:AdProvider|undefined){if(!provider)return '';if(provider.type==='affiliate'){const url=affiliateUrl(provider.url);if(!url)return '';return '<aside aria-label="Advertisement" style="margin:24px 0;padding:16px;border:1px solid #dfd6ed;border-radius:12px"><small>ADV · Affiliate</small><p>'+escapeHtml(provider.bannerText)+'</p><a href="'+escapeHtml(url)+'" target="_blank" rel="sponsored noopener noreferrer">'+escapeHtml(provider.name)+' ↗</a></aside>'}if(!adDeliveryEnabled()||!/^ca-pub-\d{16}$/.test(provider.publisherId)||!/^\d{10}$/.test(provider.slotId))return '';const host=adSettings.hostPublisherId;return '<aside aria-label="Advertisement" style="margin:24px 0;text-align:center"><small>Advertisement</small><p><a href="'+escapeHtml(adSettings.privacyUrl)+'" rel="noopener noreferrer">Privacy policy</a></p><ins class="adsbygoogle" style="display:block" data-ad-client="'+provider.publisherId+'" data-ad-host="'+host+'" data-ad-slot="'+provider.slotId+'" data-ad-format="auto" data-full-width-responsive="true"></ins></aside><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+host+'" crossorigin="anonymous"></script><script>(window.adsbygoogle=window.adsbygoogle||[]).push({});</script>'}
export async function initializeAdvertising(){
  const savedAds=storageReady()?JSON.stringify(getRecord('settings','adsense-settings')||null):await readFile(AD_SETTINGS,'utf8').catch((e:NodeJS.ErrnoException)=>{if(e.code==='ENOENT')return '';throw e});if(savedAds&&savedAds!=='null'){try{adSettings=validateAdSettings(JSON.parse(savedAds))}catch(e){console.error('Invalid AdSense settings; advertising disabled',e)}}
}
export function purgeAdIndex(id:string){adProfiles.delete(id)}
export function publicAdMarkup(id:string,pid?:string){const index=adProfiles.get(id);return adMarkup(pid===undefined?index?.profile:index?.posts.get(pid))}
export async function handleAdSettings(req:IncomingMessage,res:ServerResponse,path:string,method:string,canManageAds:boolean):Promise<boolean>{
  if(path==='adsense-settings'){
   if(!canManageAds){send(res,403,{error:'Instance administrator required'});return true}
   if(method==='GET'){send(res,200,{settings:adSettings});return true}
   if(method==='PUT'){const next=validateAdSettings(await body(req));const write=adSettingsQueue.catch(()=>{}).then(async()=>{if(storageReady())putRecord('settings','adsense-settings',next);else await atomicText(AD_SETTINGS,JSON.stringify(next));adSettings=next});adSettingsQueue=write;await write;send(res,200,{settings:adSettings});return true}
  }
 return false;
}
type Mutate=<T>(id:string,identity:Identity,fn:(x:SocialUser)=>Promise<T>|T,regeneratePublic?:boolean)=>Promise<T>;
export async function handleAdProviders(req:IncomingMessage,res:ServerResponse,path:string,method:string,identity:Identity,mutate:Mutate):Promise<boolean>{
 const id=identity.id;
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
 return false;
}
