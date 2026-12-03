import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStorage,closeStorage} from './sqlite-store.js';
import {createProfileKey,certifyProfileKey,verifyProfileCertificate,signValue,verifyValue,ensureProfileKey,readProfileKey,rotateProfileKey,rotateAllProfileKeys,publicKeyStatus,profileUrl} from './profile-federation.js';
const issuer='https://a.example',id='u_'+'1'.repeat(40),other='u_'+'2'.repeat(40),profile=profileUrl(id,issuer);
test('certificate and signature bind the issuer, profile and current key',()=>{
 const instance=createProfileKey(),key=createProfileKey(),next=createProfileKey();
 const cert=certifyProfileKey(profile,issuer,key,instance.privateKey);
 const intent={profile,profileKeyId:key.keyId,text:'hello'};
 const signature=signValue(intent,key.privateKey);
 const publicKey=verifyProfileCertificate(cert,issuer,profile,key.keyId,instance.publicKey);
 assert.equal(verifyValue(intent,signature,publicKey),true);
 assert.equal(verifyValue({...intent,text:'changed'},signature,publicKey),false);
 assert.equal(verifyValue(intent,signature,next.publicKey),false);
 assert.throws(()=>verifyProfileCertificate(cert,issuer,profileUrl(other,issuer),key.keyId,instance.publicKey));
 assert.throws(()=>verifyProfileCertificate(cert,issuer,profile,next.keyId,instance.publicKey));
 assert.throws(()=>verifyProfileCertificate({...cert,certificate:{...cert.certificate,publicKey:next.publicKey}},issuer,profile,key.keyId,instance.publicKey));
 const newCert=certifyProfileKey(profile,issuer,next,instance.privateKey);
 assert.throws(()=>verifyProfileCertificate(newCert,issuer,profile,key.keyId,instance.publicKey));
});
test('individual and bulk rotation persist distinct current keys and expose no private material',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ownsfera-profile-keys-'));
 try{await openStorage(root);const a=ensureProfileKey(id),b=ensureProfileKey(other);assert.notEqual(a.keyId,b.keyId);assert.equal(ensureProfileKey(id).keyId,a.keyId);const rotated=rotateProfileKey(id);assert.notEqual(rotated.keyId,a.keyId);assert.equal(readProfileKey(other)?.keyId,b.keyId);assert.deepEqual(Object.keys(publicKeyStatus(rotated)).sort(),['createdAt','keyId']);assert.equal(rotateAllProfileKeys([id,other]),2);assert.notEqual(readProfileKey(id)?.keyId,rotated.keyId);assert.notEqual(readProfileKey(other)?.keyId,b.keyId);assert.throws(()=>ensureProfileKey('../bad'))}finally{closeStorage();await rm(root,{recursive:true,force:true})}
});
