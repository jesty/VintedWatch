import React,{useEffect,useRef} from 'react';
export function ReadArticle({id,read,paused,onRead,children}:{id:string;read:boolean;paused:boolean;onRead:(id:string)=>Promise<void>;children:React.ReactNode}){
 const ref=useRef<HTMLElement>(null),callback=useRef(onRead);callback.current=onRead;
 useEffect(()=>{
  const node=ref.current;if(!node||read||paused||typeof IntersectionObserver==='undefined')return;
  let timer:ReturnType<typeof setTimeout>|undefined,visible=false,pending=false,done=false,active=true;
  const clear=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined}};
  const check=()=>{clear();if(!active||!visible||document.hidden||pending||done)return;timer=setTimeout(()=>{timer=undefined;if(!active||!visible||document.hidden)return;pending=true;void callback.current(id).then(()=>{done=true},()=>{pending=false;check()})},5000)};
  const observer=new IntersectionObserver(([entry])=>{if(!entry)return;const area=entry.boundingClientRect.width*Math.min(entry.boundingClientRect.height,entry.rootBounds?.height||window.innerHeight);const next=entry.isIntersecting&&area>0&&entry.intersectionRect.width*entry.intersectionRect.height>=area*.5;if(next!==visible){visible=next;check()}},{threshold:Array.from({length:101},(_,i)=>i/100)});
  observer.observe(node);document.addEventListener('visibilitychange',check);
  return()=>{active=false;clear();observer.disconnect();document.removeEventListener('visibilitychange',check)};
 },[id,read,paused]);
 return <article ref={ref} className="sw-entry">{children}</article>
}
