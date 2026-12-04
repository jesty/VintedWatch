import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {demoActive} from '../../demo.js';
import {storageReady,getRecord,putRecord} from '../../sqlite-store.js';
import {publicBase} from '../feed/public-urls.js';
import type {SocialUser} from '../feed/types.js';
const validId=(id:string)=>/^u_[a-f0-9]{40}$/.test(id);
type SocialStats={followers:number;following:number;reads24h:number};
const followers=new Map<string,Set<string>>();
const following=new Map<string,Set<string>>();
const reads=new Map<string,{total:number;buckets:Map<number,number>}>();
const expiration=new Map<number,Set<string>>();
let dirty=false;
let lastMinute=Math.floor(Date.now()/60000);
export function targetIds(user:SocialUser){const ids=new Set<string>();for(const source of user.sources){if(source.type!=='user')continue;try{const u=new URL(source.url);const m=/^\/social\/u\/([a-f0-9]{40})\/$/.exec(u.pathname);if(u.origin===publicBase().origin&&m)ids.add('u_'+m[1])}catch{}}return ids}
export function syncEdges(id:string,next:Set<string>){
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
export function recordFeedRead(id:string){if(!demoActive(id))return;advanceReads();addRead(id,lastMinute,1);dirty=true}
export function socialStats(id:string):SocialStats{advanceReads();return {followers:followers.get(id)?.size||0,following:following.get(id)?.size||0,reads24h:reads.get(id)?.total||0}}


export const followersOf=(id:string):ReadonlySet<string>|undefined=>followers.get(id);
export const followingOf=(id:string):ReadonlySet<string>|undefined=>following.get(id);
export async function initializeFeedReads(DIR:string,atomicText:(path:string,content:string)=>Promise<void>){
  const saved=storageReady()?JSON.stringify(getRecord('settings','feed-reads')||{}):await readFile(join(DIR,'feed-reads.json'),'utf8').catch((e:NodeJS.ErrnoException)=>{if(e.code==='ENOENT')return '{}';throw e});
  lastMinute=Math.floor(Date.now()/60000);
  for(const [id,buckets] of Object.entries(JSON.parse(saved))){if(!validId(id)||!Array.isArray(buckets))continue;for(const entry of buckets){if(!Array.isArray(entry))continue;const [minute,count]=entry;if(Number.isSafeInteger(minute)&&minute>lastMinute-1440&&minute<=lastMinute&&Number.isSafeInteger(count)&&count>0)addRead(id,minute,count)}}
  let writing=false;
  setInterval(async()=>{advanceReads();if(!dirty||writing)return;writing=true;dirty=false;try{const value=Object.fromEntries([...reads].map(([id,r])=>[id,[...r.buckets]]));if(storageReady())putRecord('settings','feed-reads',value);else await atomicText(join(DIR,'feed-reads.json'),JSON.stringify(value))}catch(e){dirty=true;console.error('Feed statistics save failed',e)}finally{writing=false}},30000).unref();
}
export function purgeProfileStats(id:string){syncEdges(id,new Set());for(const follower of followers.get(id)||[]){following.get(follower)?.delete(id)}followers.delete(id);reads.delete(id);for(const set of expiration.values())set.delete(id);dirty=true;const saved=getRecord<Record<string,unknown>>('settings','feed-reads');if(saved&&Object.hasOwn(saved,id)){delete saved[id];putRecord('settings','feed-reads',saved)}}
