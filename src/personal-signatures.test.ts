import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultPersonalSignaturePolicy,parsePersonalSignaturePolicy,personalProofAllowed,personalActivityKinds} from './personal-signatures.js';
test('personal signature policies are opt-in and independent',()=>{
 const p=defaultPersonalSignaturePolicy();
 for(const kind of personalActivityKinds){assert.equal(p.incoming[kind],false);assert.equal(p.outgoing[kind],false)}
 p.outgoing.post=true;
 assert.equal(p.incoming.post,false);
 assert.deepEqual(parsePersonalSignaturePolicy(p),p);
});
test('policy rejects incomplete and non-boolean inputs',()=>{
 assert.throws(()=>parsePersonalSignaturePolicy({}));
 const p=defaultPersonalSignaturePolicy();
 assert.throws(()=>parsePersonalSignaturePolicy({...p,outgoing:{...p.outgoing,post:'true'}}));
 assert.throws(()=>parsePersonalSignaturePolicy({...p,incoming:{...p.incoming,unknown:true}}));
});
test('invalid proof never passes and lifecycle protection cannot be downgraded',()=>{
 for(const required of [false,true])for(const original of [false,true]){
  assert.equal(personalProofAllowed(required,'valid',original),true);
  assert.equal(personalProofAllowed(required,'invalid',original),false);
  assert.equal(personalProofAllowed(required,'absent',original),!required&&!original);
 }
});
