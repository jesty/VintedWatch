import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,userPath} from './modules/profiles/repository.js';
test('social repository defaults are independent and preserve identity',()=>{
 const identity={id:'u_'+'a'.repeat(40),name:'Author',provider:'passkey' as const};
 const first=blank(identity),second=blank(identity);
 first.seen.push('example');first.profile.nick='Changed';
 assert.equal(second.profile.nick,'Author');assert.deepEqual(second.seen,[]);assert.equal(second.version,1);
});
test('social repository rejects invalid and traversal identifiers',()=>{
 for(const id of ['../other','u_short','/tmp/file'])assert.throws(()=>userPath(id),/Invalid user/);
 assert.ok(userPath('u_'+'a'.repeat(40)).endsWith('u_'+'a'.repeat(40)+'.json'));
});
