import {remoteJson,origin} from './comment-federation.js';
import {readIdentityPin} from './personal-identity-store.js';
import {synchronizeRemotePersonalIdentity} from './personal-identity-sync.js';
import {verifyPersonalDelegation} from './personal-delegation.js';
import {trustedDeviceCredential} from './personal-identity.js';
import {verifyPersonalActivity,type PersonalActivity} from './personal-proof.js';
import type {PersonalEnvelope} from './personal-enforcement.js';
import type {PersonalActivityKind} from './personal-signatures.js';

export async function requirePersonalFederation(target:string){
 const issuer=new URL(target).origin;
 const discovery=await remoteJson(issuer+'/.well-known/secondwatch.json');
 if(discovery?.origin!==issuer||discovery?.version!==1||discovery?.personalSignatures!==1)throw Error('Remote personal signatures unavailable');
}
export async function refreshPersonalSender(actor:string,proof:PersonalEnvelope|undefined){
 if(new URL(actor).origin!==origin()&&(proof!==undefined||readIdentityPin(actor)))await synchronizeRemotePersonalIdentity(actor);
}
export async function verifyOutgoingPersonal(expected:PersonalActivity,proof:PersonalEnvelope|undefined){
 const pin=readIdentityPin(expected.actor);
 if(!proof){
  if(pin?.state.policy.outgoing[expected.kind])throw Error('Personal signature required');
  return;
 }
 if(!pin)throw Error('Untrusted personal signature');
 const {verified}=await verifyPersonalDelegation(proof.delegation,proof.assertion,trustedDeviceCredential(pin.state,proof.delegation.credentialId));
 if(!verifyPersonalActivity(expected,proof,verified))throw Error('Invalid personal signature');
}
export function requireOutgoingProof(actor:string,kind:PersonalActivityKind,proof:PersonalEnvelope|undefined){
 if(!proof&&readIdentityPin(actor)?.state.policy.outgoing[kind])throw Error('Personal signature required');
}
