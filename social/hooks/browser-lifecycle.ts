import {useEffect,useState,type RefObject} from 'react';
import '../shared/browser-globals.js';

export function readTheme(storage?:Pick<Storage,'getItem'>){
 try{storage=storage??localStorage;return (storage.getItem('secondwatch-theme')??storage.getItem('secondwatch-feed-theme'))==='dark'}catch{return false}
}
export function applyTheme(dark:boolean,doc:Document=document,storage?:Pick<Storage,'setItem'>){
 doc.documentElement.dataset.secondwatchTheme=dark?'dark':'light';
 doc.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#201729':'#ffffff');
 try{(storage??localStorage).setItem('secondwatch-theme',dark?'dark':'light')}catch{}
}
export function subscribeTheme(update:(dark:boolean)=>void,target:Window=window){
 const sync=(e:StorageEvent)=>{if(e.key==='secondwatch-theme')update(e.newValue==='dark')};
 target.addEventListener('storage',sync);return ()=>target.removeEventListener('storage',sync);
}
export function useTheme(){
 const [darkMode,setDarkMode]=useState(()=>readTheme());
 useEffect(()=>{applyTheme(darkMode)},[darkMode]);
 useEffect(()=>subscribeTheme(setDarkMode),[]);
 return [darkMode,setDarkMode] as const;
}
export function remainingDemoSeconds(expires:number,now=Date.now()){
 return Math.max(0,Math.ceil((expires-now)/1000));
}
export function startDemoTimer(expiry:()=>number,update:(n:number)=>void,expire:()=>void){
 const tick=()=>{const n=remainingDemoSeconds(expiry());update(n);if(!n)expire()};
 const timer=setInterval(tick,1000);tick();return ()=>clearInterval(timer);
}
export function useDemoSession(){
 const [remaining,setRemaining]=useState(remainingDemoSeconds(window.__VW_DEMO_EXPIRES__||0));
 useEffect(()=>{if(!window.__VW_DEMO__)return;return startDemoTimer(()=>window.__VW_DEMO_EXPIRES__||0,setRemaining,()=>location.replace('/'))},[]);
 return remaining;
}
export function subscribeMenuViewport(element:HTMLElement,target:Window=window){
 const viewport=target.visualViewport;
 const resize=()=>{const bottom=(viewport?.offsetTop||0)+(viewport?.height||target.innerHeight);element.style.maxHeight=Math.max(0,bottom-element.getBoundingClientRect().top-12)+'px'};
 resize();target.addEventListener('resize',resize);viewport?.addEventListener('resize',resize);viewport?.addEventListener('scroll',resize);
 return()=>{target.removeEventListener('resize',resize);viewport?.removeEventListener('resize',resize);viewport?.removeEventListener('scroll',resize)};
}
export function useMenuViewport(open:boolean,ref:RefObject<HTMLElement|null>){
 useEffect(()=>{if(open&&ref.current)return subscribeMenuViewport(ref.current)},[open,ref]);
}
export function subscribeNetwork(reload:()=>unknown,setOffline:(value:boolean)=>void,target:Window=window){
 const back=()=>void reload();const gone=()=>setOffline(true);
 target.addEventListener('online',back);target.addEventListener('offline',gone);
 return()=>{target.removeEventListener('online',back);target.removeEventListener('offline',gone)};
}
export function useNetworkStatus(reload:()=>unknown,setOffline:(value:boolean)=>void){
 useEffect(()=>subscribeNetwork(reload,setOffline),[reload,setOffline]);
}
