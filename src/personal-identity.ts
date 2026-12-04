import {createHash} from 'node:crypto';
import {verifyAuthenticationResponse,type AuthenticationResponseJSON} from '@simplewebauthn/server';
import {defaultPersonalSignaturePolicy,parsePersonalSignaturePolicy,personalActivityKinds,type PersonalSignaturePolicy} from './personal-signatures.js';
import type {TrustedPersonalCredential} from './personal-delegation.js';

export type IdentityCredential={id:string;publicKey:string;role:'device'|'recovery'};
export type IdentityChange=
 |{type:'genesis';credential:IdentityCredential}
 |{type:'add';credential:IdentityCredential}
 |{type:'revoke';credentialId:string}
 |{type:'recover';credential:IdentityCredential}
 |{type:'policy';policy:PersonalSignaturePolicy};
export type IdentityEvent={version:1;actor:string;sequence:number;previous:string|null;authorizer:string;change:IdentityChange};
export type SignedIdentityEvent={event:IdentityEvent;assertion:AuthenticationResponseJSON;newCredentialAssertion?:AuthenticationResponseJSON};
export type IdentityState={actor:string;sequence:number;head:string;genesis:string;credentials:IdentityCredential[];retired:string[];policy:PersonalSignaturePolicy};
const digest=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const hex=/^[a-f0-9]{64}$/;
function exact(value:unknown,keys:string[]){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k)))throw Error('Invalid identity event fields')}
function binary(value:string,max:number){if(typeof value!=='string'||value.length>max||!/^[A-Za-z0-9_-]+$/.test(value))throw Error('Invalid identity key encoding');const result=Buffer.from(value,'base64url');if(!result.length||result.toString('base64url')!==value)throw Error('Invalid identity key encoding');return result}
function credentialFields(c:IdentityCredential){exact(c,['id','publicKey','role']);binary(c.id,2048);binary(c.publicKey,4096);if(c.role!=='device'&&c.role!=='recovery')throw Error('Invalid credential role');return [c.id,c.publicKey,c.role]}
function actorOrigin(actor:string){if(typeof actor!=='string'||actor.length>2048)throw Error('Invalid actor');const u=new URL(actor);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.href!==actor||!/^\/social\/u\/[a-f0-9]{40}\/$/.test(u.pathname))throw Error('Invalid actor');return u.origin}
export function identityEventBytes(e:IdentityEvent):Buffer{
 exact(e,['version','actor','sequence','previous','authorizer','change']);actorOrigin(e.actor);binary(e.authorizer,2048);
 if(e.version!==1||!Number.isSafeInteger(e.sequence)||e.sequence<1||(e.sequence===1?e.previous!==null:typeof e.previous!=='string'||!hex.test(e.previous)))throw Error('Invalid identity event sequence');
 const c=e.change;let fields:unknown[];
 switch(c.type){
 case 'genesis':case 'add':case 'recover':exact(c,['type','credential']);fields=[c.type,...credentialFields(c.credential)];break;
 case 'revoke':exact(c,['type','credentialId']);binary(c.credentialId,2048);fields=[c.type,c.credentialId];break;
 case 'policy':{exact(c,['type','policy']);const p=parsePersonalSignaturePolicy(c.policy);fields=[c.type,personalActivityKinds.map(k=>p.outgoing[k]),personalActivityKinds.map(k=>p.incoming[k])];break;}
 default:throw Error('Invalid identity change');
 }
 return Buffer.from(JSON.stringify(['ownsfera:personal-identity:v1',e.version,e.actor,e.sequence,e.previous,e.authorizer,fields]),'utf8');
}
export function identityChallenge(e:IdentityEvent){return createHash('sha256').update(identityEventBytes(e)).digest('base64url')}
export function identityEventHash(e:IdentityEvent){return digest(identityEventBytes(e))}
export function credentialFingerprint(c:IdentityCredential){credentialFields(c);return digest(Buffer.from(JSON.stringify(['ownsfera:credential:v1',c.id,c.publicKey]),'utf8'))}

// Derive transitions only from the last locally pinned state, never from a state supplied by the actor's server.
export function planIdentityTransition(current:IdentityState|undefined,e:IdentityEvent):{signer:IdentityCredential;next:IdentityState}{
 const head=identityEventHash(e),c=e.change;
 if(!current){
  if(e.sequence!==1||c.type!=='genesis'||c.credential.role!=='device'||e.authorizer!==c.credential.id)throw Error('Identity genesis required');
  return {signer:c.credential,next:{actor:e.actor,sequence:1,head,genesis:head,credentials:[structuredClone(c.credential)],retired:[],policy:defaultPersonalSignaturePolicy()}};
 }
 if(e.actor!==current.actor||e.sequence!==current.sequence+1||e.previous!==current.head||c.type==='genesis')throw Error('Identity continuity violation');
 const signer=current.credentials.find(k=>k.id===e.authorizer);
 if(!signer)throw Error('Unknown or revoked authorizer');
 if((signer.role==='recovery')!==(c.type==='recover'))throw Error('Invalid authorizer role');
 const next=structuredClone(current);next.sequence=e.sequence;next.head=head;
 if(c.type==='add'||c.type==='recover'){
  if(next.retired.includes(c.credential.id)||next.credentials.some(k=>k.id===c.credential.id||k.publicKey===c.credential.publicKey))throw Error('Credential already known');
  if(c.type==='recover'){
   if(c.credential.role!=='device')throw Error('Recovery requires a new device');
   next.retired.push(...next.credentials.filter(k=>k.role==='device').map(k=>k.id));
   next.credentials=next.credentials.filter(k=>k.role==='recovery');
  }
  next.credentials.push(structuredClone(c.credential));
 }else if(c.type==='revoke'){
  if(!next.credentials.some(k=>k.id===c.credentialId))throw Error('Unknown credential');
  next.credentials=next.credentials.filter(k=>k.id!==c.credentialId);next.retired.push(c.credentialId);
 }else if(c.type==='policy')next.policy=parsePersonalSignaturePolicy(c.policy);
 if(!next.credentials.some(k=>k.role==='device'))throw Error('Cannot remove last device');
 return {signer,next};
}

// A genesis assertion proves possession, not the human identity of the first key (TOFU).
// The caller MUST commit the result using a compare-and-swap on the pinned head.
export async function verifyIdentityEvent(current:IdentityState|undefined,signed:SignedIdentityEvent):Promise<IdentityState>{
 const {event,assertion}=signed,{signer,next}=planIdentityTransition(current,event);
 const origin=actorOrigin(event.actor);
 if(assertion.id!==signer.id)throw Error('Wrong identity authorizer');
 const result=await verifyAuthenticationResponse({response:assertion,expectedChallenge:identityChallenge(event),expectedOrigin:origin,expectedRPID:new URL(origin).hostname,credential:{id:signer.id,publicKey:binary(signer.publicKey,4096),counter:0},requireUserVerification:true});
 if(!result.verified)throw Error('Invalid identity assertion');
 if(event.change.type==='add'||event.change.type==='recover'){
  const added=event.change.credential,proof=signed.newCredentialAssertion;
  if(!proof||proof.id!==added.id)throw Error('New credential proof of possession required');
  const possession=await verifyAuthenticationResponse({response:proof,expectedChallenge:identityChallenge(event),expectedOrigin:origin,expectedRPID:new URL(origin).hostname,credential:{id:added.id,publicKey:binary(added.publicKey,4096),counter:0},requireUserVerification:true});
  if(!possession.verified)throw Error('Invalid new credential proof of possession');
 }
 return next;
}
// Identity events are replay-protected by the pinned sequence/head; counter zero intentionally
// permits historical chain verification and synchronized passkeys. This does not detect cloned keys.
export function trustedDeviceCredential(state:IdentityState,id:string):TrustedPersonalCredential{
 const credential=state.credentials.find(k=>k.id===id&&k.role==='device');
 if(!credential)throw Error('Untrusted or revoked personal credential');
 const origin=actorOrigin(state.actor);
 return {actor:state.actor,id,publicKey:binary(credential.publicKey,4096),origin,rpId:new URL(origin).hostname,counter:0};
}
