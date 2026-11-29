/* Native WebAuthn UI; the server verifies every challenge and cryptographic signature. */
(()=>{
 'use strict';
 const t=value=>window.SW_I18N?.t(value)||value;
 const supported=()=>Boolean(window.isSecureContext&&window.PublicKeyCredential&&navigator.credentials);
 const api=async(path,payload,method='POST')=>{
  const res=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:payload===undefined?undefined:JSON.stringify(payload)});
  const data=await res.json();
  if(!res.ok)throw Error(t(data.error||'Passkey request failed'));
  return data;
 };
 const decode=value=>{
  const input=value.replace(/-/g,'+').replace(/_/g,'/');
  const raw=atob(input+'='.repeat((4-input.length%4)%4));
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
 };
 const encode=buffer=>{
  const bytes=new Uint8Array(buffer);
  let text='';for(const byte of bytes)text+=String.fromCharCode(byte);
  return btoa(text).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 };
 const withBuffers=options=>({
  ...options,
  challenge:decode(options.challenge),
  ...(options.user?{user:{...options.user,id:decode(options.user.id)}}:{}),
  ...(options.excludeCredentials?{excludeCredentials:options.excludeCredentials.map(c=>({...c,id:decode(c.id)}))}:{}),
  ...(options.allowCredentials?{allowCredentials:options.allowCredentials.map(c=>({...c,id:decode(c.id)}))}:{})
 });
 function credentialJSON(cred){
  if(typeof cred.toJSON==='function')return cred.toJSON();
  const response=cred.response;
  const shared={
   id:cred.id,rawId:encode(cred.rawId),type:cred.type,
   authenticatorAttachment:cred.authenticatorAttachment||undefined,
   clientExtensionResults:cred.getClientExtensionResults()
  };
  if(response.attestationObject)return {...shared,response:{
   clientDataJSON:encode(response.clientDataJSON),
   attestationObject:encode(response.attestationObject),
   transports:response.getTransports?.()||[]
  }};
  return {...shared,response:{
   clientDataJSON:encode(response.clientDataJSON),
   authenticatorData:encode(response.authenticatorData),
   signature:encode(response.signature),
   userHandle:response.userHandle?encode(response.userHandle):undefined
  }};
 }
 function message(error){
  if(error?.name==='NotAllowedError')return t('Passkey operation cancelled or not allowed');
  return t(error?.message||'Passkey request failed');
 }
 async function busy(button,task){
  if(!supported()){alert(t('Passkeys require a compatible browser and HTTPS'));return}
  button.disabled=true;const original=button.textContent;
  button.textContent=t('Waiting for passkey…');
  try{await task()}catch(error){alert(message(error))}
  finally{button.disabled=false;button.textContent=original}
 }
 async function login(button){
  await busy(button,async()=>{
   const options=await api('/api/passkeys/login/options');
   const cred=await navigator.credentials.get({publicKey:withBuffers(options)});
   if(!cred)throw Error('Passkey operation cancelled or not allowed');
   await api('/api/passkeys/login/verify',credentialJSON(cred));
   location.href='/';
  });
 }
 async function signup(button){
  await busy(button,async()=>{
   if(!confirm(t('Create a passkey-only account? If you lose all passkeys, this account cannot be recovered.'))){return}
   const options=await api('/api/passkeys/signup/options');
   const cred=await navigator.credentials.create({publicKey:withBuffers(options)});
   if(!cred)throw Error('Passkey operation cancelled or not allowed');
   await api('/api/passkeys/signup/verify',credentialJSON(cred));
   location.href='/';
  });
 }
 let managementInitialized=false;
 function createManagement(){
  const button=document.getElementById('registerPasskey');
  const list=document.getElementById('passkeyList');
  if(!button||!list||managementInitialized)return;
  managementInitialized=true;
  if(window.__VW_GUEST_MODE__){button.hidden=true;list.hidden=true;return}
  if(!supported()){button.hidden=true;list.textContent=t('Passkeys require a compatible browser and HTTPS');return}
  async function refresh(){
   const data=await api('/api/passkeys',undefined,'GET');
   list.replaceChildren();
   if(!data.passkeys.length){list.textContent=t('No passkeys registered');return}
   for(const key of data.passkeys){
    const row=document.createElement('div');row.className='sw-passkey-row';
    const name=document.createElement('span');
    const date=new Date(key.createdAt).toLocaleDateString(document.documentElement.lang);
    name.textContent=t('Passkey')+' · '+date;
    const del=document.createElement('button');del.type='button';del.textContent=t('Remove');del.className='btn';
    del.onclick=async()=>{
     if(!confirm(t('Remove this passkey?')))return;
     try{await api('/api/passkeys/'+encodeURIComponent(key.id),undefined,'DELETE');await refresh()}
     catch(error){alert(message(error))}
    };
    row.append(name,del);list.append(row);
   }
  }
  button.addEventListener('click',()=>busy(button,async()=>{
   const options=await api('/api/passkeys/register/options');
   const credential=await navigator.credentials.create({publicKey:withBuffers(options)});
   if(!credential)throw Error('Passkey operation cancelled or not allowed');
   await api('/api/passkeys/register/verify',credentialJSON(credential));
   await refresh();alert(t('Passkey added. You can now sign in without Google or Facebook.'));
  }));
  refresh().catch(error=>{list.textContent=message(error)});
 }
 function init(){
  document.querySelectorAll('[data-passkey-login]').forEach(button=>{
   if(!supported()){button.hidden=true;return}
   button.addEventListener('click',()=>login(button));
  });
  document.querySelectorAll('[data-passkey-signup]').forEach(button=>{
   if(!supported()){button.hidden=true;return}
   button.addEventListener('click',()=>signup(button));
  });
  createManagement();
  // Feed's React menu can mount after this script. Attach once when it appears.
  if(!managementInitialized){
   const observer=new MutationObserver(()=>{
    createManagement();
    if(managementInitialized)observer.disconnect();
   });
   observer.observe(document.body,{childList:true,subtree:true});
   window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
  }
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();