import {useEffect} from 'react';

export function subscribeNetworkStatus(reload:()=>unknown,setOffline:(value:boolean)=>void){
 const back=()=>void reload();
 const gone=()=>setOffline(true);
 window.addEventListener('online',back);
 window.addEventListener('offline',gone);
 return ()=>{
  window.removeEventListener('online',back);
  window.removeEventListener('offline',gone);
 };
}
export function useNetworkStatus(reload:()=>unknown,setOffline:(value:boolean)=>void){
 useEffect(()=>subscribeNetworkStatus(reload,setOffline),[reload,setOffline]);
}
