import {useState,useEffect,useCallback} from 'react';
import {watchApi} from '../../api/client';
import type {FollowedWatch} from '../../model/types';
export function useFollowedWatches(page:string,setError:(v:string)=>void){
 const [followedWatches,setFollowedWatches]=useState<FollowedWatch[]>([]);
 const reloadWatches=useCallback(async()=>{const result=await watchApi<{watches:FollowedWatch[]}>('state');setFollowedWatches(result.watches)},[]);
 useEffect(()=>{if(!page.startsWith('/social/settings'))return;let stopped=false;const refresh=()=>void reloadWatches().catch(e=>{if(!stopped)setError((e as Error).message)});refresh();const timer=setInterval(refresh,15000);return ()=>{stopped=true;clearInterval(timer)}},[page,reloadWatches]);
 return {followedWatches,reloadWatches};
}
