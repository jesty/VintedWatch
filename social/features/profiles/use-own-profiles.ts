import {useEffect,useState} from 'react';
export function useOwnProfiles(menu:boolean){
 const [ownProfiles,setOwnProfiles]=useState<{id:string;name:string}[]>([]);
 useEffect(()=>{if(menu&&!window.__VW_GUEST_MODE__)void fetch('/api/family',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(v=>setOwnProfiles(v?.profiles||[])).catch(()=>{})},[menu]);

 return ownProfiles;
}
