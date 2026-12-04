import {readPersonalReceipt,type PersonalEnvelope} from './personal-enforcement.js';
import {publicationContentDigest,type PersonalPublication} from './personal-publications.js';
import {verifyPersonalActivity,type PersonalActivity} from './personal-proof.js';
import {verifyPersonalDelegation} from './personal-delegation.js';
import {trustedDeviceCredential,type IdentityState} from './personal-identity.js';

export type PublicationProofBundle={version:1;publication:PersonalPublication;proof:PersonalEnvelope};
// Feed fields can be truncated or normalized by ordinary RSS readers. Carry the
// original signed projection separately. Never include a server secret.
export function publicationProofBundle(actor:string,p:PersonalPublication):PublicationProofBundle|undefined{
 if(!p.personalActivityId)return;
 const receipt=readPersonalReceipt(actor,p.personalActivityId);
 if(!receipt?.proof||receipt.activity.target!==actor+'post/'+p.id||receipt.activity.contentDigest!==publicationContentDigest(p,'create'))return;
 const publication:PersonalPublication={id:p.id,type:p.type,title:p.title,text:p.text,image:p.image,link:p.link,mediaKind:p.mediaKind,images:p.images,storyDesign:p.storyDesign,ageRating:p.ageRating,aiGenerated:p.aiGenerated,adv:p.adv,adProviderId:p.adProviderId};
 return {version:1,publication,proof:receipt.proof};
}
export function encodePublicationProof(bundle:PublicationProofBundle){
 const bytes=Buffer.from(JSON.stringify(bundle),'utf8');
 if(bytes.length>64000)throw Error('Publication proof exceeds size limit');
 return bytes.toString('base64url');
}
export function decodePublicationProof(raw:string):PublicationProofBundle|undefined{
 try{
  if(typeof raw!=='string'||raw.length>86000||!/^[A-Za-z0-9_-]+$/.test(raw))return;
  const bytes=Buffer.from(raw,'base64url');
  if(bytes.length>64000||bytes.toString('base64url')!==raw)return;
  const value=JSON.parse(bytes.toString('utf8')) as PublicationProofBundle;
  if(value?.version!==1||!value.publication||!value.proof?.activity||!value.proof.delegation)return;
  return value;
 }catch{return undefined}
}
// Historical verification is distinct from live mutation acceptance. No claim
// of trustworthy publication time: the signed clock is chosen by the author.
// Require a currently trusted credential, and never permit future-dated proof.
export async function verifyPublicationBundle(bundle:PublicationProofBundle,actor:string,target:string,identity:IdentityState,now=Date.now()):Promise<boolean>{
 try{
  if(bundle.version!==1||identity.actor!==actor)return false;
  const p=bundle.publication,a=bundle.proof.activity;
  if(!/^[a-f0-9-]{36}$/.test(p.id)||!['post','story'].includes(p.type)||target!==actor+'post/'+p.id||a.issuedAt>now)return false;
  const expected:PersonalActivity={version:1,actor,kind:p.type,operation:'create',activityId:a.activityId,target,audience:'public',contentDigest:publicationContentDigest(p,'create'),originalId:null,nonce:a.nonce,issuedAt:a.issuedAt,expiresAt:a.expiresAt};
  const credential=trustedDeviceCredential(identity,bundle.proof.delegation.credentialId);
  const {verified}=await verifyPersonalDelegation(bundle.proof.delegation,bundle.proof.assertion,credential,a.issuedAt);
  return verifyPersonalActivity(expected,bundle.proof,verified,a.issuedAt);
 }catch{return false}
}
