import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import {activityBytes,delegationChallenge,personalContentDigest,verifyPersonalActivity,type PersonalActivity,type PersonalDelegation} from './personal-proof.js';
const nonce=()=>randomBytes(32).toString('base64url');
function fixture(){
 const now=Date.now(),actor='https://example.test/social/u/'+'a'.repeat(40)+'/';
 const key=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const delegation:PersonalDelegation={version:1,actor,credentialId:nonce(),deviceKey:key.publicKey.export({format:'der',type:'spki'}).toString('base64url'),kinds:['post'],issuedAt:now-1000,expiresAt:now+60000,nonce:nonce()};
 const activity:PersonalActivity={version:1,actor,kind:'post',operation:'create',activityId:actor+'post/1',target:actor,audience:'public',contentDigest:personalContentDigest(Buffer.from('hello')),originalId:null,nonce:nonce(),issuedAt:now-500,expiresAt:now+5000};
 const signature=sign('sha256',activityBytes(activity),{key:key.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
 return {now,activity,proof:{activity,signature},trusted:{delegation,credentialFingerprint:'a'.repeat(64)}};
}
test('valid scoped proof verifies, altered expected content does not',()=>{
 const {now,activity,proof,trusted}=fixture();
 assert.equal(verifyPersonalActivity(activity,proof,trusted,now),true);
 assert.equal(verifyPersonalActivity({...activity,contentDigest:'b'.repeat(64)},proof,trusted,now),false);
 assert.equal(verifyPersonalActivity({...activity,audience:'private'},proof,trusted,now),false);
 assert.equal(verifyPersonalActivity(activity,{...proof,signature:'A'.repeat(86)},trusted,now),false);
});
test('expired, wrong scope and substituted device keys fail',()=>{
 const {now,activity,proof,trusted}=fixture();
 assert.equal(verifyPersonalActivity(activity,proof,trusted,now+6000),false);
 assert.equal(verifyPersonalActivity(activity,proof,{...trusted,delegation:{...trusted.delegation,kinds:['comment']}},now),false);
 const other=fixture();
 assert.equal(verifyPersonalActivity(activity,proof,{...trusted,delegation:{...trusted.delegation,deviceKey:other.trusted.delegation.deviceKey}},now),false);
});
test('delegation challenge binds device and scope; lifecycle requires original id',()=>{
 const {activity,trusted}=fixture(),d=trusted.delegation;
 assert.notEqual(delegationChallenge(d),delegationChallenge({...d,kinds:['comment']}));
 assert.notEqual(delegationChallenge(d),delegationChallenge({...d,nonce:nonce()}));
 assert.throws(()=>activityBytes({...activity,operation:'delete'}));
});
