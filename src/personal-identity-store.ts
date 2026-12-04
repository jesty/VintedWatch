import {getRecord,putRecord,transaction} from './sqlite-store.js';
import {verifyIdentityEvent, identityEventHash, type IdentityState,type SignedIdentityEvent} from './personal-identity.js';
const kind='personal-identity-pin';
export type IdentityPin={state:IdentityState;events:SignedIdentityEvent[];trust:'tofu'|'verified'};
export function readIdentityPin(actor:string){return getRecord<IdentityPin>(kind,actor)}
// Each verifier owns its pin. Never replace a pin with a remote snapshot.
export async function appendIdentityEvent(signed:SignedIdentityEvent,expectedGenesis?:string):Promise<IdentityPin>{
 const actor=signed.event.actor,prior=readIdentityPin(actor);
 const next=await verifyIdentityEvent(prior?.state,signed);
 if(expectedGenesis!==undefined&&next.genesis!==expectedGenesis)throw Error('Identity fingerprint mismatch');
 return transaction(()=>{
  const current=readIdentityPin(actor);
  if(current?.state.head!==prior?.state.head)throw Error('Identity changed concurrently; refetch chain');
  const pin:IdentityPin={state:next,events:[...(current?.events||[]),structuredClone(signed)],trust:current?.trust==='verified'||expectedGenesis!==undefined?'verified':'tofu'};
  putRecord(kind,actor,pin);return pin;
 });
}
// expectedGenesis must be obtained through an independent trusted channel.
export function confirmIdentityPin(actor:string,expectedGenesis:string):IdentityPin{
 return transaction(()=>{
  const pin=readIdentityPin(actor);
  if(!pin||pin.state.genesis!==expectedGenesis)throw Error('Identity fingerprint mismatch');
  const next:IdentityPin={...pin,trust:'verified'};putRecord(kind,actor,next);return next;
 });
}

export type IdentityCheckpoint={actor:string;sequence:number;head:string;genesis:string};
export function identityCheckpoint(pin:IdentityPin):IdentityCheckpoint{
 const {actor,sequence,head,genesis}=pin.state;return {actor,sequence,head,genesis};
}
// Compare checkpoints received through independent channels. A matching prefix
// is not proof of freshness; a longer remote chain must be verified before trust.
export function compareIdentityCheckpoint(pin:IdentityPin,remote:IdentityCheckpoint):'match'|'older'|'ahead'|'conflict'{
 if(remote.actor!==pin.state.actor||remote.genesis!==pin.state.genesis||!Number.isSafeInteger(remote.sequence)||remote.sequence<1||!/^[a-f0-9]{64}$/.test(remote.head))return 'conflict';
 if(remote.sequence>pin.state.sequence)return 'ahead';
 if(identityEventHash(pin.events[remote.sequence-1].event)!==remote.head)return 'conflict';
 return remote.sequence===pin.state.sequence?'match':'older';
}
// Verify a bounded suffix before any writes. A bad event must not partially update the pin.
export async function synchronizeIdentity(actor:string,base:IdentityCheckpoint|null,events:SignedIdentityEvent[],expectedGenesis?:string):Promise<IdentityPin>{
 if(!Array.isArray(events)||events.length<1||events.length>64||Buffer.byteLength(JSON.stringify(events))>512_000)throw Error('Invalid identity synchronization batch');
 const prior=readIdentityPin(actor);
 if(prior?(!base||compareIdentityCheckpoint(prior,base)!=='match'):base!==null)throw Error('Identity synchronization base mismatch');
 let state=prior?.state;
 for(const signed of events){
  if(signed.event.actor!==actor)throw Error('Identity actor mismatch');
  state=await verifyIdentityEvent(state,signed);
 }
 if(!state||expectedGenesis!==undefined&&state.genesis!==expectedGenesis)throw Error('Identity fingerprint mismatch');
 const next=state;
 return transaction(()=>{
  const current=readIdentityPin(actor);
  if(current?.state.head!==prior?.state.head)throw Error('Identity changed concurrently');
  const pin:IdentityPin={state:next,events:[...(current?.events||[]),...structuredClone(events)],trust:current?.trust==='verified'||expectedGenesis!==undefined?'verified':'tofu'};
  putRecord(kind,actor,pin);return pin;
 });
}
