import {getRecord,putRecord,transaction} from './sqlite-store.js';
import {verifyIdentityEvent, type IdentityState,type SignedIdentityEvent} from './personal-identity.js';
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
