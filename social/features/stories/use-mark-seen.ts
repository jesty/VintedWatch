import {useCallback,type RefObject,type Dispatch,type SetStateAction} from 'react';
import {api} from '../../api/client';
import type {SocialState} from '../../model/types';
export function useMarkSeen(sessionSeen:RefObject<Set<string>>,setState:Dispatch<SetStateAction<SocialState|null>>,setError:(v:string)=>void){
 const markSeen=useCallback((ids:string[])=>{const keys=[...new Set(ids)];if(!keys.length)return;keys.forEach(key=>sessionSeen.current.add(key));setState(old=>old?{...old,seen:[...new Set([...old.seen,...keys])]}:old);void (async()=>{try{for(let n=0;n<keys.length;n+=1000)await api('seen','POST',{ids:keys.slice(n,n+1000)})}catch(e){setError((e as Error).message)}})()},[]);

 return markSeen;
}
