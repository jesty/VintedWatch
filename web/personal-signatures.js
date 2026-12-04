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
 window.SW_PersonalSignatures=Object.freeze({createDeviceKey,delegationChallenge,contentDigest,nonce});
})();
