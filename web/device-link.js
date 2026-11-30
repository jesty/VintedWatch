/* Add this device: show a 120-second QR containing only the public request ID.
 * Keep the private pairing secret exclusively in this browser session.
 */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id);
 const start=el('start'),next=el('continue'),cancel=el('cancel'),alertBox=el('alert'),
  code=el('code'),timer=el('timer'),seconds=el('seconds'),status=el('status'),errorBox=el('error');
 let pair=null,interval=0,checking=false,approved=false,confirmed=false,registering=false;
 const api=async(path,payload)=>{
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload||{})});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Request failed');return data;
 };
 const error=message=>{errorBox.hidden=!message;errorBox.textContent=message};
 const decode=value=>{
  const raw=atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4));
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
 };
 const encode=buffer=>{
  let s='';for(const byte of new Uint8Array(buffer))s+=String.fromCharCode(byte);
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 };
 const withBuffers=options=>({
  ...options,challenge:decode(options.challenge),
  ...(options.user?{user:{...options.user,id:decode(options.user.id)}}:{}),
  ...(options.excludeCredentials?{excludeCredentials:options.excludeCredentials.map(c=>({...c,id:decode(c.id)}))}:{})
 });
 function credentialJSON(cred){
  if(typeof cred.toJSON==='function')return cred.toJSON();
  const response=cred.response;
  return {id:cred.id,rawId:encode(cred.rawId),type:cred.type,
   authenticatorAttachment:cred.authenticatorAttachment||undefined,
   clientExtensionResults:cred.getClientExtensionResults(),
   response:{clientDataJSON:encode(response.clientDataJSON),attestationObject:encode(response.attestationObject),transports:response.getTransports?.()||[]}
  };
 }
 function reset(){
  approved=false;confirmed=false;registering=false;
  alertBox.hidden=true;next.hidden=true;cancel.hidden=true;code.hidden=true;timer.hidden=true;
  start.hidden=false;start.disabled=false;
 }
 async function startPair(){
  if(!window.isSecureContext||!window.PublicKeyCredential||!navigator.credentials){
   error('Passkeys require a compatible browser and HTTPS.');return;
  }
  clearInterval(interval);pair=null;reset();start.disabled=true;error('');
  try{
   pair=await api('/api/devices/start');
   code.src=pair.qr;code.hidden=false;timer.hidden=false;start.hidden=true;
   status.textContent='Scan this QR with your already signed-in device, within 120 seconds.';
   interval=setInterval(()=>{void poll()},950);
   void poll();
  }catch(e){start.disabled=false;error(e.message)}
 }
 async function poll(){
  if(!pair||checking||registering)return;
  checking=true;
  const left=Math.max(0,Math.ceil((pair.expiresAt-Date.now())/1000));
  seconds.textContent=String(left);
  try{
   const response=await fetch('/api/devices/status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:pair.id,secret:pair.secret}),cache:'no-store'});
   const info=await response.json();
   if(!response.ok)throw Error(info.error||'Link expired');
   if(info.status==='approved'){
    clearInterval(interval);approved=true;code.hidden=true;timer.hidden=true;
    status.textContent='Your existing device approved the request. Create a passkey on this new device.';
    next.hidden=false;start.hidden=true;
    if(info.existingAccount){
     alertBox.hidden=false;cancel.hidden=false;
     next.textContent='I understand · Continue';
    }else{
     // A signed-out device can still hold passkeys for a different account:
     // always explain that existing accounts and data cannot be merged.
     confirmed=false;
     next.textContent='Review and create passkey';
    }
   }else if(info.status==='registering'){
    status.textContent='Passkey registration in progress on this device.';
   }
  }catch(e){
   clearInterval(interval);reset();status.textContent='This QR expired. Generate a new one.';
   error(e.message);
  }finally{checking=false}
 }
 async function enroll(){
  if(!approved||!pair||registering)return;
  if(!confirmed){
   if(!confirm('Important: linking this device does NOT merge data from another account previously used here. That other account is not deleted, but its data may become permanently inaccessible if you lose its original passkey. This device will show the main account\'s data after linking. Do you want to continue?'))return;
   confirmed=true;alertBox.hidden=true;cancel.hidden=true;
  }
  registering=true;next.disabled=true;status.textContent='Authenticate using your new device passkey or biometrics…';error('');
  try{
   const options=await api('/api/devices/link/options',{id:pair.id,secret:pair.secret});
   const credential=await navigator.credentials.create({publicKey:withBuffers(options)});
   if(!credential)throw Error('Passkey authentication was cancelled');
   await api('/api/devices/link/verify',{id:pair.id,secret:pair.secret,credential:credentialJSON(credential)});
   status.textContent='New device added! Your original account and data remain unchanged.';
   location.assign('/social/devices');
  }catch(e){registering=false;next.disabled=false;error(e.message);status.textContent='Registration failed. Restart pairing if the approval has expired.'}
 }
 start.addEventListener('click',()=>void startPair());
 next.addEventListener('click',()=>void enroll());
 cancel.addEventListener('click',()=>{clearInterval(interval);pair=null;reset();status.textContent='Link cancelled. Your existing account is unchanged.'});
 window.addEventListener('pagehide',()=>clearInterval(interval),{once:true});
 // The login action "Add this device" shows the first QR immediately.
 // The button remains available to renew it after 120 seconds.
 void startPair();
})();
