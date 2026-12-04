import type {IncomingMessage,ServerResponse} from 'node:http';
import type {RegistrationResponseJSON} from '@simplewebauthn/server';
import {correctOrigin,type Identity} from '../auth.js';
import {listSessions,renameSession,revokeSession,revokeOtherSessions} from '../device-sessions.js';
import {registrationOptions,verifyRegistration,listPasskeys,deletePasskey,renamePasskey} from '../passkeys.js';
import {json,body} from './http.js';

// Caller must enforce authentication and sensitive-action confirmation first.
export async function handleDeviceRoutes(req:IncomingMessage,res:ServerResponse,url:URL,identity:Identity,GUEST:boolean):Promise<boolean>{
 const id=identity.id;
  // Browser sessions are distinct from WebAuthn passkeys: a synced passkey may
  // authorize several laptops/phones while remaining a single credential.
  if(!GUEST&&identity.profileScope&&(url.pathname.startsWith('/api/passkeys')||url.pathname.startsWith('/api/devices'))){json(res,403,{error:'Restricted passkey cannot manage devices'});return true;}
  if(!GUEST&&req.method==='DELETE'&&url.pathname==='/api/devices/sessions'){if(!correctOrigin(req)||!identity.sessionId){json(res,403,{error:'Current session required'});return true;}json(res,200,{revoked:revokeOtherSessions(identity.id,identity.sessionId)});return true;}
  if(!GUEST&&req.method==='GET'&&url.pathname==='/api/devices/sessions'){
   json(res,200,{sessions:listSessions(id,identity.sessionId)});return true;
  }
  if(!GUEST&&/^\/api\/devices\/sessions\/[a-zA-Z0-9_-]{32}$/.test(url.pathname)){
   if(!correctOrigin(req)){json(res,403,{error:'Request origin not allowed'});return true;}
   const sid=url.pathname.split('/').pop()!;
   if(req.method==='PATCH'){
    const input=await body(req);
    json(res,200,{session:renameSession(id,sid,String(input.name||''))});return true;
   }
   if(req.method==='DELETE'){
    revokeSession(id,sid,identity.sessionId);
    json(res,200,{ok:true});return true;
   }
  }
  if(!GUEST&&req.method==='GET'&&url.pathname==='/api/passkeys'){
   json(res,200,{passkeys:await listPasskeys(id,identity.credentialId)});return true;
  }
  if(!GUEST&&req.method==='POST'&&url.pathname==='/api/passkeys/register/options'){
   json(res,200,await registrationOptions(identity,res));return true;
  }
  if(!GUEST&&req.method==='POST'&&url.pathname==='/api/passkeys/register/verify'){
   await verifyRegistration(identity,req,res,await body(req,256*1024) as RegistrationResponseJSON);
   json(res,200,{ok:true});return true;
  }
  if(!GUEST&&req.method==='PATCH'&&url.pathname.startsWith('/api/passkeys/')){
   const credentialId=url.pathname.slice('/api/passkeys/'.length);
   if(!credentialId||credentialId.length>1024||!/^[a-zA-Z0-9_-]+$/.test(credentialId)){json(res,400,{error:'Invalid passkey'});return true;}
   const input=await body(req);
   json(res,200,{passkey:await renamePasskey(id,credentialId,String(input.name||''))});return true;
  }
  if(!GUEST&&req.method==='DELETE'&&url.pathname.startsWith('/api/passkeys/')){
   const credentialId=url.pathname.slice('/api/passkeys/'.length);
   if(!credentialId||credentialId.length>1024||!/^[a-zA-Z0-9_-]+$/.test(credentialId)){json(res,400,{error:'Invalid passkey'});return true;}
   if(identity.provider==='passkey'&&!identity.credentialId){json(res,403,{error:'Please sign in with your passkey again before removing another device.'});return true;}
   if(!await deletePasskey(id,credentialId,identity.credentialId)){json(res,404,{error:'Passkey not found'});return true;}
   json(res,200,{ok:true});return true;
  }
 return false;
}
