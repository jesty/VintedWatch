import React,{useEffect,useState} from 'react';
export type PushSettings={publicKey:string;sources:string[];comments:boolean;reactions:boolean};
type Api=<T=any>(path:string,method?:string,body?:unknown)=>Promise<T>;
export function PushControls({api,t,settings,onChange}:{api:Api;t:(s:string)=>string;settings:PushSettings|null;onChange:(s:PushSettings)=>void}){
 const [active,setActive]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const supported='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 useEffect(()=>{if(supported)void navigator.serviceWorker.getRegistration('/').then(r=>r?.pushManager.getSubscription()).then(s=>setActive(!!s)).catch(()=>{});},[supported]);
 const toggle=async()=>{if(!settings||busy)return;setBusy(true);setError('');try{
 const registration=await navigator.serviceWorker.register('/sw.js');const old=await registration.pushManager.getSubscription();
 if(active&&old){await api('push/unsubscribe','POST',{endpoint:old.endpoint});await old.unsubscribe();setActive(false)}
 else {if(await Notification.requestPermission()!=='granted')throw Error('Notification permission denied');const key=Uint8Array.from(atob(settings.publicKey.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-settings.publicKey.length%4)%4)),c=>c.charCodeAt(0));const sub=old||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});await api('push/subscribe','POST',sub.toJSON());setActive(true)}
 }catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 const save=async(comments:boolean,reactions:boolean)=>{setBusy(true);setError('');try{onChange(await api<PushSettings>('push/preferences','PUT',{comments,reactions}))}catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 return <section className="sw-card sw-push-settings"><h2>{t('Notifications')}</h2><p>{t('Push notifications on this device')}</p>{supported?<button type="button" className="sw-secondary" disabled={!settings||busy} onClick={()=>void toggle()}>{t(active?'Disable push notifications':'Enable push notifications')}</button>:<p>{t('Push notifications unavailable on this device')}</p>}{settings&&<><label><input type="checkbox" checked={settings.comments} disabled={busy} onChange={e=>void save(e.target.checked,settings.reactions)}/>{t('Comments')}</label><label><input type="checkbox" checked={settings.reactions} disabled={busy} onChange={e=>void save(settings.comments,e.target.checked)}/>{t('Reactions')}</label></>}{error&&<p role="alert">{t(error)}</p>}</section>
}
