/* Experimental primitives only; not loaded by production pages. */
(()=>{
 'use strict';
 const kinds=['post','story','comment','reaction','share','follow','message'];
 const encoder=new TextEncoder();
 const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const bytes=(domain,fields)=>encoder.encode(JSON.stringify([domain,...fields]));
 const activityBytes=a=>bytes('ownsfera:personal-activity:v1',[a.version,a.actor,a.kind,a.operation,a.activityId,a.target,a.audience,a.contentDigest,a.originalId,a.nonce,a.issuedAt,a.expiresAt]);
 const delegationBytes=d=>bytes('ownsfera:personal-delegation:v1',[d.version,d.actor,d.credentialId,d.deviceKey,kinds.filter(k=>d.kinds.includes(k)),d.issuedAt,d.expiresAt,d.nonce]);
 const nonce=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
 async function createDeviceKey(){
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  const deviceKey=encode(await crypto.subtle.exportKey('spki',pair.publicKey));
  // Private key remains inside this closure; no export or server upload.
  return Object.freeze({deviceKey,signActivity:async activity=>encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,activityBytes(activity)))});
 }
 async function delegationChallenge(d){return encode(await crypto.subtle.digest('SHA-256',delegationBytes(d)))}
 async function contentDigest(data){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')}
 const decode=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),c=>c.charCodeAt(0));
 async function assertion(id,challenge){
  const credential=await navigator.credentials.get({publicKey:{challenge:decode(challenge),rpId:location.hostname,allowCredentials:[{type:'public-key',id:decode(id)}],userVerification:'required',timeout:60000}});
  if(!credential||credential.id!==id)throw Error('Personal credential not authorized');
  const r=credential.response;
  return {id:credential.id,rawId:encode(credential.rawId),type:credential.type,clientExtensionResults:credential.getClientExtensionResults(),response:{clientDataJSON:encode(r.clientDataJSON),authenticatorData:encode(r.authenticatorData),signature:encode(r.signature),...(r.userHandle?{userHandle:encode(r.userHandle)}:{})}};
 }
 async function authorizeDevice(actor,credentialId,scope=kinds,ttl=3600000){
  if(new URL(actor).origin!==location.origin||!scope.length||scope.some(k=>!kinds.includes(k))||new Set(scope).size!==scope.length||!Number.isSafeInteger(ttl)||ttl<=0||ttl>86400000)throw Error('Invalid personal delegation scope');
  const device=await createDeviceKey(),issuedAt=Date.now();
  const delegation={version:1,actor,credentialId,deviceKey:device.deviceKey,kinds:[...scope],issuedAt,expiresAt:issuedAt+ttl,nonce:nonce()};
  const proof=await assertion(credentialId,await delegationChallenge(delegation));
  return Object.freeze({expiresAt:delegation.expiresAt,sign:async fields=>{
   const now=Date.now();
   if(now>=delegation.expiresAt||!scope.includes(fields.kind))throw Error('Personal delegation expired or out of scope');
   const activity={version:1,actor,kind:fields.kind,operation:fields.operation,activityId:fields.activityId||crypto.randomUUID(),target:fields.target,audience:fields.audience,contentDigest:fields.contentDigest,originalId:fields.originalId??null,nonce:nonce(),issuedAt:now,expiresAt:Math.min(now+120000,delegation.expiresAt)};
   return {activity,signature:await device.signActivity(activity),delegation:structuredClone(delegation),assertion:structuredClone(proof)};
  }});
 }
 function identityBytes(e){
  const c=e.change;
  const fields=c.type==='policy'?[c.type,kinds.map(k=>c.policy.outgoing[k]),kinds.map(k=>c.policy.incoming[k])]:c.type==='revoke'?[c.type,c.credentialId]:[c.type,c.credential.id,c.credential.publicKey,c.credential.role];
  return bytes('ownsfera:personal-identity:v1',[e.version,e.actor,e.sequence,e.previous,e.authorizer,fields]);
 }
 async function signIdentityEvent(event){
  if(new URL(event.actor).origin!==location.origin)throw Error('Invalid identity origin');
  const challenge=encode(await crypto.subtle.digest('SHA-256',identityBytes(event)));
  const signed={event:structuredClone(event),assertion:await assertion(event.authorizer,challenge)};
  if(event.change.type==='add'||event.change.type==='recover')signed.newCredentialAssertion=await assertion(event.change.credential.id,challenge);
  return signed;
 }
 window.SW_PersonalSignatures=Object.freeze({createDeviceKey,delegationChallenge,contentDigest,nonce,authorizeDevice,signIdentityEvent,identityFingerprint:e=>contentDigest(identityBytes(e))});
})();
