import {createHash} from 'node:crypto';
import type {AuthenticationResponseJSON} from '@simplewebauthn/server';
import {readIdentityPin} from './personal-identity-store.js';
import {trustedDeviceCredential} from './personal-identity.js';
import {verifyPersonalDelegation} from './personal-delegation.js';
import {activityBytes,verifyPersonalActivity,type PersonalActivity,type PersonalDelegation} from './personal-proof.js';
import {personalProofAllowed,type PersonalActivityKind} from './personal-signatures.js';
import {getRecord,putRecord,transaction} from './sqlite-store.js';

export type PersonalEnvelope={activity:PersonalActivity;signature:string;delegation:PersonalDelegation;assertion:AuthenticationResponseJSON};
type Receipt={activity:PersonalActivity;proof:PersonalEnvelope|null;acceptedAt:number};
const receiptKind='personal-activity-receipt',nonceKind='personal-activity-nonce';
const key=(...parts:string[])=>createHash('sha256').update(JSON.stringify(parts)).digest('hex');
export function readPersonalReceipt(actor:string,id:string){return getRecord<Receipt>(receiptKind,key(actor,id))}

// expected must be independently reconstructed from the actual mutation, including
// the recipient and canonical content digest, not copied from the submitted proof.
// apply must be synchronous and participate in this same SQLite transaction.
export async function enforcePersonalActivity<T>(expected:PersonalActivity,recipient:string,proof:PersonalEnvelope|undefined,apply:()=>T,additionalKinds:PersonalActivityKind[]=[]):Promise<T>{
 activityBytes(expected);
 const sender=readIdentityPin(expected.actor),receiver=readIdentityPin(recipient);
 const original=expected.originalId===null?undefined:readPersonalReceipt(expected.actor,expected.originalId);
 if(expected.originalId!==null&&(!original||original.activity.kind!==expected.kind||original.activity.target!==expected.target||original.activity.audience!==expected.audience))throw Error('Unknown or mismatched original personal activity');
 const kinds=[expected.kind,...additionalKinds];
 const required=kinds.some(kind=>!!sender?.state.policy.outgoing[kind]||!!receiver?.state.policy.incoming[kind]);
 let valid=false;
 let delegationExpires:number|undefined;
 if(proof!==undefined){
  if(!sender||!proof||Buffer.byteLength(JSON.stringify(proof))>65536)throw Error('Untrusted personal signature');
  const trusted=trustedDeviceCredential(sender.state,proof.delegation.credentialId);
  const {verified}=await verifyPersonalDelegation(proof.delegation,proof.assertion,trusted);
  valid=additionalKinds.every(kind=>verified.delegation.kinds.includes(kind))&&verifyPersonalActivity(expected,proof,verified);
  delegationExpires=verified.delegation.expiresAt;
 }
 if(!personalProofAllowed(required,proof===undefined?'absent':valid?'valid':'invalid',!!original?.proof))throw Error('Valid personal signature required');
 return transaction(()=>{
  if(readIdentityPin(expected.actor)?.state.head!==sender?.state.head||readIdentityPin(recipient)?.state.head!==receiver?.state.head)throw Error('Personal identity changed; retry');
  const now=Date.now();
  if(now<expected.issuedAt||now>expected.expiresAt||(delegationExpires!==undefined&&now>delegationExpires))throw Error('Personal activity expired');
  const id=key(expected.actor,expected.activityId),nonce=key(expected.actor,expected.nonce);
  if(getRecord(receiptKind,id)||getRecord(nonceKind,nonce))throw Error('Personal activity replay');
  if(expected.originalId!==null){
   const latest=readPersonalReceipt(expected.actor,expected.originalId);
   if(!latest||latest.acceptedAt!==original?.acceptedAt)throw Error('Original activity changed; retry');
  }
  const result=apply();
  if(result&&typeof (result as {then?:unknown}).then==='function')throw Error('Personal activity mutation must be synchronous');
  putRecord(receiptKind,id,{activity:expected,proof:proof??null,acceptedAt:now} satisfies Receipt);
  putRecord(nonceKind,nonce,{activityId:expected.activityId});
  return result;
 });
}
