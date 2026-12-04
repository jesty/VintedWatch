import {remoteJson,origin} from './comment-federation.js';
import {readIdentityPin,identityCheckpoint,compareIdentityCheckpoint,synchronizeIdentity,type IdentityPin,type IdentityCheckpoint} from './personal-identity-store.js';
import {identityEventHash,type SignedIdentityEvent} from './personal-identity.js';

const inflight=new Map<string,Promise<IdentityPin|undefined>>();
export function synchronizeRemotePersonalIdentity(actor:string):Promise<IdentityPin|undefined>{
 const u=new URL(actor);
 if(u.origin===origin())return Promise.resolve(readIdentityPin(actor));
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.href!==actor||!/^\/social\/u\/[a-f0-9]{40}\/$/.test(u.pathname))return Promise.reject(Error('Invalid personal identity actor'));
 const pending=inflight.get(actor);if(pending)return pending;
 if(inflight.size>=32)return Promise.reject(Error('Too many identity synchronization requests'));
 const work=(async()=>{
  let pin=readIdentityPin(actor);
  for(let page=0;page<4;page++){
   const after=pin?.state.sequence??0;
   const data=await remoteJson(actor+'personal-identity.json?after='+after) as {checkpoint:IdentityCheckpoint;events:SignedIdentityEvent[];next:number};
   const c=data?.checkpoint;
   if(!c||c.actor!==actor||!Number.isSafeInteger(c.sequence)||c.sequence<1||c.sequence<after||!/^[a-f0-9]{64}$/.test(c.head)||!/^[a-f0-9]{64}$/.test(c.genesis)||!Array.isArray(data.events)||data.events.length>16||data.next!==after+data.events.length||data.next>c.sequence)throw Error('Invalid remote identity checkpoint');
   if(pin&&compareIdentityCheckpoint(pin,c)==='conflict')throw Error('Remote personal identity conflict');
   if(data.next===c.sequence){
    const last=data.events.at(-1);
    if((last?identityEventHash(last.event):pin?.state.head)!==c.head)throw Error('Remote identity head mismatch');
   }
   if(!pin&&(!data.events.length||identityEventHash(data.events[0].event)!==c.genesis))throw Error('Invalid remote identity genesis');
   if(data.events.length)pin=await synchronizeIdentity(actor,pin?identityCheckpoint(pin):null,data.events);
   if(pin?.state.genesis!==c.genesis)throw Error('Remote identity genesis mismatch');
   if(pin&&compareIdentityCheckpoint(pin,c)==='match')return pin;
   if(!data.events.length)throw Error('Incomplete remote identity chain');
  }
  throw Error('Identity synchronization page limit reached');
 })();
 inflight.set(actor,work);
 void work.finally(()=>inflight.delete(actor)).catch(()=>{});
 return work;
}
