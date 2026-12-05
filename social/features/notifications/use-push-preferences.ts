import {useState,useEffect} from 'react';
import {api} from '../../api/client';
import type {PushSettings} from '../../push-settings';
export function usePushPreferences(setError:(v:string)=>void){
 const [pushSettings,setPushSettings]=useState<PushSettings|null>(null);
 useEffect(()=>{if(!window.__VW_GUEST_MODE__)void api<PushSettings>('push').then(setPushSettings).catch(()=>{})},[]);
 const [pushBusy,setPushBusy]=useState(false);
 const changePush=(key:string,enabled:boolean)=>{if(pushBusy)return;setPushBusy(true);void api<PushSettings>('push/preferences','PUT',{key,enabled}).then(setPushSettings).catch(e=>setError((e as Error).message)).finally(()=>setPushBusy(false))};
 return {pushSettings,setPushSettings,pushBusy,changePush};
}
