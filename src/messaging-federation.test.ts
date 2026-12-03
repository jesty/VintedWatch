import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createProfileKey,certifyProfileKey,signValue,profileUrl} from './profile-federation.js';
import {validateWire,checkAck,type Wire,type AckIntent} from './messaging-federation.js';
import type {MessagePayload} from './messaging-store.js';
const a='https://a.example',b='https://b.example',alice='u_'+'a'.repeat(40),bob='u_'+'b'.repeat(40);
const now=Date.now(),payload:MessagePayload={id:randomUUID(),sender:profileUrl(alice,a),recipient:profileUrl(bob,b),name:'Alice',text:'Hi',created:now,operation:'message'};
test('DM envelope is domain separated, binds sender and target, and enforces freshness',()=>{
 const i:Wire={version:1,type:'ownsfera-dm-v1',issuer:a,audience:b,issued:now,nonce:randomUUID(),profileKeyId:'a'.repeat(64),payload};
 assert.deepEqual(validateWire(i,b,now),payload);
 assert.throws(()=>validateWire(i,a,now));
 assert.throws(()=>validateWire(i,b,now+120001));
 assert.throws(()=>validateWire({...i,payload:{...payload,sender:profileUrl(alice,b)}},b,now));
 assert.throws(()=>validateWire({...i,payload:{...payload,text:'x'.repeat(4001)}},b,now));
});
test('delivery acknowledgement requires both signatures and the original message id',()=>{
 const server=createProfileKey(),profile=createProfileKey(),cert=certifyProfileKey(payload.recipient,b,profile,server.privateKey);
 const intent:AckIntent={version:1,type:'ownsfera-dm-ack-v1',issuer:b,audience:a,sender:payload.recipient,recipient:payload.sender,id:payload.id,operation:'message',created:payload.created,issued:now,profileKeyId:profile.keyId};
 const envelope={intent,signature:signValue(intent,server.privateKey),profileSignature:signValue(intent,profile.privateKey)};
 assert.doesNotThrow(()=>checkAck(envelope,payload,server.publicKey,cert,now));
 assert.throws(()=>checkAck({...envelope,profileSignature:''},payload,server.publicKey,cert,now));
 assert.throws(()=>checkAck(envelope,{...payload,id:randomUUID()},server.publicKey,cert,now));
 assert.throws(()=>checkAck(envelope,payload,server.publicKey,cert,now+120001));
});
