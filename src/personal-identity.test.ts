import {test} from 'node:test';
import assert from 'node:assert/strict';
import {identityChallenge,planIdentityTransition,verifyIdentityEvent,type IdentityEvent,type IdentityCredential,type IdentityState,type IdentityChange} from './personal-identity.js';
import {defaultPersonalSignaturePolicy} from './personal-signatures.js';
const actor='https://example.test/social/u/'+'a'.repeat(40)+'/';
const key=(n:number,role:IdentityCredential['role']='device'):IdentityCredential=>({id:Buffer.from([n]).toString('base64url'),publicKey:Buffer.from([n,99]).toString('base64url'),role});
const a=key(1),b=key(2),r=key(3,'recovery'),c=key(4);
const genesis:IdentityEvent={version:1,actor,sequence:1,previous:null,authorizer:a.id,change:{type:'genesis',credential:a}};
const event=(state:IdentityState,authorizer:string,change:IdentityChange):IdentityEvent=>({version:1,actor,sequence:state.sequence+1,previous:state.head,authorizer,change});
const initial=()=>planIdentityTransition(undefined,genesis).next;
const apply=(s:IdentityState,authorizer:string,change:IdentityChange)=>planIdentityTransition(s,event(s,authorizer,change)).next;
test('pinned identity rejects replacement, rollback and unknown authorizers',()=>{
 const s=initial();
 assert.throws(()=>planIdentityTransition(s,{...genesis,authorizer:b.id,change:{type:'genesis',credential:b}}));
 assert.throws(()=>planIdentityTransition(s,event(s,b.id,{type:'add',credential:b})));
 assert.throws(()=>planIdentityTransition(s,{...event(s,a.id,{type:'add',credential:b}),previous:'0'.repeat(64)}));
});
test('revoked credentials cannot authorize or be silently restored',()=>{
 let s=apply(initial(),a.id,{type:'add',credential:b});
 s=apply(s,b.id,{type:'revoke',credentialId:a.id});
 assert.throws(()=>apply(s,a.id,{type:'add',credential:c}));
 assert.throws(()=>apply(s,b.id,{type:'add',credential:a}));
 assert.throws(()=>apply(s,b.id,{type:'revoke',credentialId:b.id}));
});
test('recovery requires pre-authorized recovery credential and replaces active devices',()=>{
 let s=apply(initial(),a.id,{type:'add',credential:r});
 assert.throws(()=>apply(s,r.id,{type:'policy',policy:defaultPersonalSignaturePolicy()}));
 assert.throws(()=>apply(s,a.id,{type:'recover',credential:c}));
 s=apply(s,r.id,{type:'recover',credential:c});
 assert.deepEqual(s.credentials.map(k=>k.id),[r.id,c.id]);
 assert.ok(s.retired.includes(a.id));
});
test('policy changes are included in challenge',()=>{
 const s=initial(),p=defaultPersonalSignaturePolicy(),e=event(s,a.id,{type:'policy',policy:p});
 const first=identityChallenge(e);
 p.outgoing.post=true;
 assert.notEqual(identityChallenge(e),first);
 assert.equal(planIdentityTransition(s,e).next.policy.outgoing.post,true);
});
test('malformed assertion cannot establish trust',async()=>{
 await assert.rejects(verifyIdentityEvent(undefined,{event:genesis,assertion:{id:b.id} as never}));
});
