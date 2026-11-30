import React,{useEffect,useState} from 'react';
import {QrScanner} from './qr-tools';

type T=(value:string)=>string;
export default function Devices({t}:{t:T}){
 const [scanner,setScanner]=useState(false);
 const [pendingId,setPendingId]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [success,setSuccess]=useState(false);
 useEffect(()=>{
  const id=new URLSearchParams(window.location.search).get('approve');
  if(id)setPendingId(id);
 },[]);
 const acceptQr=(url:string)=>{
  setScanner(false);setError('');setSuccess(false);
  try{
   const candidate=new URL(url);
   if(candidate.origin!==window.location.origin||candidate.pathname!=='/social/devices')throw Error('This QR code is not a SecondWatch device pairing code.');
   const id=candidate.searchParams.get('approve');
   if(!id||!/^[a-zA-Z0-9_-]{32}$/.test(id))throw Error('Invalid pairing QR code.');
   setPendingId(id);
  }catch(e){setError((e as Error).message)}
 };
 const approve=async()=>{
  if(!pendingId||busy)return;
  if(!window.confirm(t('Allow this new device to access your existing SecondWatch account and all its Auction and Feed data? Only approve a QR shown on a device you control.')))return;
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/devices/approve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:pendingId})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Unable to approve device');
   setPendingId(null);setSuccess(true);
   window.history.replaceState(null,'','/social/devices');
  }catch(e){setError((e as Error).message)}
  finally{setBusy(false)}
 };
 const reject=()=>{
  setPendingId(null);setError('');window.history.replaceState(null,'','/social/devices');
 };
 return <div className="sw-devices-page">
  <section className="sw-card">
   <h2>{t('Devices')}</h2>
   <p>{t('Your devices use the same SecondWatch account. The primary account keeps all Auction searches, Feed follows and posts.')}</p>
   {error&&<p role="alert" className="sw-error">{error}</p>}
   {success&&<p role="status" className="sw-device-success">{t('Device approved. On the new device, authenticate with its passkey or biometrics to finish.')}</p>}
   {pendingId&&<div className="sw-device-approval" role="group" aria-label={t('Approve new device')}>
     <h3>{t('Approve new device?')}</h3>
     <p>{t('A new device is requesting access to your existing account. Approve only if you recognize its QR code. This QR expires 120 seconds after generation.')}</p>
     <div className="sw-devices-actions"><button className="sw-primary" type="button" disabled={busy} onClick={()=>void approve()}>{busy?t('Approving…'):t('Approve new device')}</button><button type="button" className="sw-secondary" onClick={reject}>{t('Cancel')}</button></div>
    </div>}
   <div className="sw-devices-actions">
    <button className="sw-primary" type="button" onClick={()=>{setScanner(true);setSuccess(false)}}>{t('Scan new device QR')}</button>
    <a className="sw-secondary sw-devices-link" href="/devices/add">{t('Show QR on this device')}</a>
   </div>
   <p className="sw-hint">{t('On the device you want to add, select Add this device at login, then use Scan new device QR here on a device where you are already signed in.')}</p>
  </section>
  <section className="sw-card sw-device-list">
   <h2>{t('My passkeys')}</h2>
   <p>{t('Give each passkey a device name. You may remove other passkeys but not the one used to sign in on this device. The last passkey for an account cannot be removed.')}</p>
   <button id="registerPasskey" type="button" className="sw-secondary">{t('Add passkey on this device')}</button>
   <div id="passkeyList" aria-live="polite" className="sw-devices-list"/>
  </section>
  {scanner&&<QrScanner onClose={()=>setScanner(false)} onFollow={acceptQr} t={t} description={t('Scan the QR code displayed on the new device.')} resultHelp={t('Review the device request before approving it.')} actionLabel={t('Review device request')}/>}
 </div>;
}
