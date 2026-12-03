import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {
 startDeviceLink,deviceLinkStatus,approveDeviceLink,linkRegistrationOwner,
 finishDeviceLink,resetDeviceLink,linkExistingCredentialOwner
} from './device-link.js';

const alice={id:'u_'+ 'a'.repeat(40),name:'Main account',provider:'passkey' as const};
const bob={id:'u_'+ 'b'.repeat(40),name:'Previous account',provider:'passkey' as const};

test('device linking uses separate secret, 120s QR and 5m approved enrollment window',()=>{
 const pending=startDeviceLink();
 assert.match(pending.id,/^[a-zA-Z0-9_-]{32}$/);
 assert.ok(pending.secret.length>=32);
 assert.ok(pending.expiresAt>Date.now()+115_000&&pending.expiresAt<=Date.now()+120_000);
 assert.equal(deviceLinkStatus(pending.id,pending.secret).status,'pending');
 assert.throws(()=>deviceLinkStatus(pending.id,'wrong'),/expired or invalid/);
 assert.throws(()=>linkRegistrationOwner(pending.id,pending.secret,true),/not approved/);
 const approved=approveDeviceLink(pending.id,alice);
 assert.ok(approved.expiresAt>Date.now()+295000&&approved.expiresAt<=Date.now()+300000);
 assert.equal(deviceLinkStatus(pending.id,pending.secret).status,'approved');
 assert.equal(linkRegistrationOwner(pending.id,pending.secret,true).id,alice.id);
 // Retrying options is allowed for the same approved account and private proof.
 assert.equal(linkRegistrationOwner(pending.id,pending.secret,true).id,alice.id);
 assert.throws(()=>linkRegistrationOwner(pending.id,'wrong',true),/expired or invalid/);
 resetDeviceLink(pending.id,pending.secret);
 assert.equal(linkRegistrationOwner(pending.id,pending.secret,true).id,alice.id);
 assert.equal(linkRegistrationOwner(pending.id,pending.secret,false).id,alice.id);
 finishDeviceLink(pending.id,pending.secret);
 assert.throws(()=>deviceLinkStatus(pending.id,pending.secret),/expired or invalid/);
});

test('existing account linking requires explicit device-side warning and prevents pairing to itself',()=>{
 const request=startDeviceLink(bob.id);
 approveDeviceLink(request.id,alice);
 assert.equal(deviceLinkStatus(request.id,request.secret).existingAccount,true);
 const own=startDeviceLink(alice.id);
 assert.throws(()=>approveDeviceLink(own.id,alice),/already signed in/);
 assert.equal(deviceLinkStatus(own.id,own.secret).status,'pending');
});

test('device onboarding browser script parses and never puts the private pairing secret in a URL',async()=>{
 const code=await readFile(new URL('../web/device-link.js',import.meta.url),'utf8');
 assert.doesNotThrow(()=>new Script(code,{filename:'device-link.js'}));
 assert.ok(code.includes("'/api/devices/status'"));
 assert.ok(!code.includes("'/api/devices/status?'"));
 const page=await readFile(new URL('../web/device-add.html',import.meta.url),'utf8');
 assert.match(page,/120-second/);
 assert.match(page,/id="code"/);
});

test('synced credential pairing requires approved-account-only authentication',async()=>{
 const app=await readFile(new URL('../web/device-link.js',import.meta.url),'utf8');
 const server=await readFile(new URL('./server.ts',import.meta.url),'utf8');
 const passkeys=await readFile(new URL('./passkeys.ts',import.meta.url),'utf8');
 assert.match(app,/InvalidStateError/);
 assert.match(app,/\/api\/devices\/link\/existing\/options/);
 assert.match(app,/navigator\.credentials\.get/);
 assert.match(app,/allowCredentials:options\.allowCredentials\.map/);
 assert.match(server,/authenticationOptions\(res,owner\.id\)/);
 assert.match(server,/verifyAuthentication\(req,res,input\.credential as AuthenticationResponseJSON,owner\.id\)/);
 assert.match(passkeys,/approvedAccountId&&key\.userId!==approvedAccountId/);
 assert.match(server,/typeof input\.name==='string'\?input\.name:undefined/);
});

test('synced credential sign-in may start immediately after QR approval or after a create failure',()=>{
 const first=startDeviceLink();
 approveDeviceLink(first.id,alice);
 assert.equal(linkExistingCredentialOwner(first.id,first.secret).id,alice.id);
 assert.equal(linkRegistrationOwner(first.id,first.secret,false).id,alice.id);
 finishDeviceLink(first.id,first.secret);
 const second=startDeviceLink();
 approveDeviceLink(second.id,alice);
 assert.equal(linkRegistrationOwner(second.id,second.secret,true).id,alice.id);
 assert.equal(linkExistingCredentialOwner(second.id,second.secret).id,alice.id);
 finishDeviceLink(second.id,second.secret);
});
