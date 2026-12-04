import {createHash,createPublicKey,verify} from 'node:crypto';
import {personalActivityKinds,type PersonalActivityKind} from './personal-signatures.js';

export type PersonalOperation='create'|'update'|'delete'|'undo';
export type PersonalActivity={version:1;actor:string;kind:PersonalActivityKind;operation:PersonalOperation;activityId:string;target:string;audience:string;contentDigest:string;originalId:string|null;nonce:string;issuedAt:number;expiresAt:number};
export type PersonalDelegation={version:1;actor:string;credentialId:string;deviceKey:string;kinds:PersonalActivityKind[];issuedAt:number;expiresAt:number;nonce:string};
export type VerifiedDelegation={delegation:PersonalDelegation;credentialFingerprint:string};
const MAX_ACTIVITY_TTL=5*60_000;
const MAX_DELEGATION_TTL=24*60*60_000;
const hash=(value:Uint8Array)=>createHash('sha256').update(value).digest('hex');
const digestPattern=/^[a-f0-9]{64}$/;
const noncePattern=/^[A-Za-z0-9_-]{22,86}$/;
const operations=['create','update','delete','undo'] as const;
function exact(value:unknown,keys:string[]):asserts value is Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k)))throw Error('Invalid personal signature payload');
}
function text(value:unknown,max=2048):value is string{return typeof value==='string'&&value.length>0&&value.length<=max&&!/[\\u0000-\\u001f\\u007f]/.test(value)}
function actorValid(actor:string){try{const u=new URL(actor);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\\/social\\/u\\/[a-f0-9]{40}\\/$/.test(u.pathname)&&u.href===actor}catch{return false}}
function timeWindow(issued:number,expires:number,max:number){return Number.isSafeInteger(issued)&&Number.isSafeInteger(expires)&&issued>0&&expires>issued&&expires-issued<=max}
function encode(domain:string,fields:unknown[]){return Buffer.from(JSON.stringify([domain,...fields]),'utf8')}
export function personalContentDigest(bytes:Uint8Array){return hash(bytes)}
export function activityBytes(a:PersonalActivity):Buffer{
 exact(a,['version','actor','kind','operation','activityId','target','audience','contentDigest','originalId','nonce','issuedAt','expiresAt']);
 if(a.version!==1||!text(a.actor)||!actorValid(a.actor)||!personalActivityKinds.includes(a.kind)||!operations.includes(a.operation)||!text(a.activityId)||!text(a.target)||!text(a.audience)||typeof a.contentDigest!=='string'||!digestPattern.test(a.contentDigest)||typeof a.nonce!=='string'||!noncePattern.test(a.nonce)||!timeWindow(a.issuedAt,a.expiresAt,MAX_ACTIVITY_TTL)||(a.operation==='create'?a.originalId!==null:!text(a.originalId)))throw Error('Invalid personal activity');
 return encode('ownsfera:personal-activity:v1',[a.version,a.actor,a.kind,a.operation,a.activityId,a.target,a.audience,a.contentDigest,a.originalId,a.nonce,a.issuedAt,a.expiresAt]);
}
function devicePublicKey(value:string){
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]{122}$/.test(value))throw Error('Invalid device key');
 const der=Buffer.from(value,'base64url'),key=createPublicKey({key:der,format:'der',type:'spki'});
 if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1'||key.export({format:'der',type:'spki'}).toString('base64url')!==value)throw Error('Invalid device key');
 return key;
}
export function delegationBytes(d:PersonalDelegation):Buffer{
 exact(d,['version','actor','credentialId','deviceKey','kinds','issuedAt','expiresAt','nonce']);
 if(d.version!==1||!text(d.actor)||!actorValid(d.actor)||typeof d.credentialId!=='string'||!/^[A-Za-z0-9_-]{1,2048}$/.test(d.credentialId)||!Array.isArray(d.kinds)||!d.kinds.length||d.kinds.some(k=>!personalActivityKinds.includes(k))||new Set(d.kinds).size!==d.kinds.length||!timeWindow(d.issuedAt,d.expiresAt,MAX_DELEGATION_TTL)||typeof d.nonce!=='string'||!noncePattern.test(d.nonce))throw Error('Invalid personal delegation');
 devicePublicKey(d.deviceKey);
 return encode('ownsfera:personal-delegation:v1',[d.version,d.actor,d.credentialId,d.deviceKey,personalActivityKinds.filter(k=>d.kinds.includes(k)),d.issuedAt,d.expiresAt,d.nonce]);
}
export function delegationChallenge(d:PersonalDelegation){return createHash('sha256').update(delegationBytes(d)).digest('base64url')}
// Call only with a delegation independently verified against a pinned WebAuthn credential.
// This is a pure verifier: callers must atomically consume the nonce and store the proof.
export function verifyPersonalActivity(expected:PersonalActivity,proof:{activity:PersonalActivity;signature:string},trusted:VerifiedDelegation,now=Date.now()):boolean{
 try{
  const a=proof.activity,d=trusted.delegation;
  const bytes=activityBytes(a);
  delegationBytes(d);
  if(!bytes.equals(activityBytes(expected))||a.actor!==d.actor||!d.kinds.includes(a.kind)||!digestPattern.test(trusted.credentialFingerprint)||a.issuedAt<d.issuedAt||a.expiresAt>d.expiresAt||now<a.issuedAt||now>a.expiresAt||now>d.expiresAt)return false;
  if(typeof proof.signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(proof.signature))return false;
  const signature=Buffer.from(proof.signature,'base64url');
  if(signature.length!==64||signature.toString('base64url')!==proof.signature)return false;
  return verify('sha256',bytes,{key:devicePublicKey(d.deviceKey),dsaEncoding:'ieee-p1363'},signature);
 }catch{return false}
}
