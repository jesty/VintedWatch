import {useEffect,useState} from 'react';
import '../shared/browser-globals.js';

export function demoSecondsRemaining(){
 return Math.max(0,Math.ceil(((window.__VW_DEMO_EXPIRES__||0)-Date.now())/1000));
}
export function subscribeDemoSession(setRemaining:(seconds:number)=>void){
 if(!window.__VW_DEMO__)return;
 const tick=()=>{
  const seconds=demoSecondsRemaining();
  setRemaining(seconds);
  if(!seconds)location.replace('/');
 };
 const timer=setInterval(tick,1000);
 tick();
 return ()=>clearInterval(timer);
}
export function useDemoSession(){
 const [remaining,setRemaining]=useState(demoSecondsRemaining);
 useEffect(()=>subscribeDemoSession(setRemaining),[]);
 return remaining;
}
