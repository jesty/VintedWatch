import {randomUUID} from 'node:crypto';
import {enforcePersonalActivity,type PersonalEnvelope} from './personal-enforcement.js';
import {personalContentDigest,type PersonalActivity} from './personal-proof.js';
import {canonicalPeer,sendMessageInTransaction,receiveMessageInTransaction,type MessagePayload} from './messaging-store.js';
import {profileUrl} from './profile-federation.js';
import {origin} from './comment-federation.js';
import {readIdentityPin} from './personal-identity-store.js';
import {synchronizeRemotePersonalIdentity} from './personal-identity-sync.js';

export function messageContentDigest(id:string,text:string){
 return personalContentDigest(Buffer.from(JSON.stringify(['ownsfera:message:v1',id,text]),'utf8'));
}
function expectedMessage(sender:string,recipient:string,id:string,text:string,proof?:PersonalEnvelope):PersonalActivity{
 const a=proof?.activity,now=Date.now();
 return {version:1,actor:sender,kind:'message',operation:'create',activityId:id,target:recipient,audience:recipient,contentDigest:messageContentDigest(id,text),originalId:null,nonce:a?.nonce??randomUUID(),issuedAt:a?.issuedAt??now,expiresAt:a?.expiresAt??now+120000};
}
export async function sendPersonalMessage(owner:string,peerInput:unknown,textInput:unknown,fallback:string,idInput:unknown,proof?:PersonalEnvelope){
 const sender=profileUrl(owner,origin()),peer=canonicalPeer(peerInput);
 if(typeof textInput!=='string'||!textInput.trim()||textInput.length>4000)throw Error('Invalid message');
 const text=textInput.trim();
 const id=typeof idInput==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(idInput)?idInput:randomUUID();
 // The existing asynchronous outbox does not yet transport expiring proofs.
 if(new URL(peer).origin!==origin()&&(proof!==undefined||readIdentityPin(sender)?.state.policy.outgoing.message||readIdentityPin(peer)?.state.policy.incoming.message))throw Error('Personal signatures for remote messages unavailable');
 const expected=expectedMessage(sender,peer,id,text,proof);
 return enforcePersonalActivity(expected,peer,proof,()=>sendMessageInTransaction(owner,peer,text,fallback,id,expected.issuedAt));
}
export async function receivePersonalMessage(owner:string,p:MessagePayload,issuer:string,nonce:string,issued:number,proof?:PersonalEnvelope){
 // Automatic read receipts are transport metadata, not authored messages.
 if(p.operation!=='message'){
  if(proof!==undefined)throw Error('Unexpected personal message proof');
  return receiveMessageInTransactionReceipt(owner,p,issuer,nonce,issued);
 }
 if(proof!==undefined||readIdentityPin(p.sender))await synchronizeRemotePersonalIdentity(p.sender);
 const expected=expectedMessage(p.sender,p.recipient,p.id,p.text,proof);
 return enforcePersonalActivity(expected,p.recipient,proof,()=>receiveMessageInTransaction(owner,p,issuer,nonce,issued));
}
import {transaction} from './sqlite-store.js';
function receiveMessageInTransactionReceipt(owner:string,p:MessagePayload,issuer:string,nonce:string,issued:number){
 return transaction(()=>receiveMessageInTransaction(owner,p,issuer,nonce,issued));
}
