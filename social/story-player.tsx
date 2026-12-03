import React,{useEffect,useRef,useState} from 'react';
import {storyVideoProgress} from '../src/publication-design';
type Embed={kind:'youtube'|'peertube';url:string;source:string};
export default function StoryPlayer({embed,paused,onEnded,onProgress,t}:{embed:Embed;paused:boolean;onEnded:()=>void;onProgress:(v:number)=>void;t:(s:string)=>string}){
 const frame=useRef<HTMLIFrameElement>(null),callbacks=useRef({onEnded,onProgress,paused});
 callbacks.current={onEnded,onProgress,paused};
 const [failed,setFailed]=useState(false);
 const [started,setStarted]=useState(false);
 const origin=new URL(embed.url).origin;
 const url=new URL(embed.url);
 if(embed.kind==='youtube'){url.searchParams.set('enablejsapi','1');url.searchParams.set('origin',location.origin);url.searchParams.set('playsinline','1');url.searchParams.set('autoplay','1');url.searchParams.set('mute','1')}
 else{url.searchParams.set('api','1');url.searchParams.set('autoplay','1');url.searchParams.set('muted','1')}
 const command=(name:string,args:unknown[]=[])=>{
  const target=frame.current?.contentWindow;if(!target)return;
  if(embed.kind==='youtube')target.postMessage(JSON.stringify({event:'command',func:name,args}),origin);
  else target.postMessage({method:name,params:args},origin);
 };
 useEffect(()=>{
  if(!started||failed)return;
  const target=frame.current?.contentWindow;
  if(!target)return;
  let ready=false;
  const send=(data:unknown)=>target.postMessage(data,origin);
  const listen=(e:MessageEvent)=>{
   if(e.origin!==origin||e.source!==target)return;
   let m=e.data;if(typeof m==='string'){try{m=JSON.parse(m)}catch{return}}
   if(!m||typeof m!=='object')return;
   if(embed.kind==='youtube'){
    if(m.event==='onReady'||m.event==='infoDelivery'||m.event==='onStateChange'){ready=true;if(callbacks.current.paused)command('pauseVideo')}
    if(m.event==='onError'){setFailed(true);return}
    const info=m.info;
    const state=m.event==='onStateChange'?info:info?.playerState;
    if(state===0&&!callbacks.current.paused)callbacks.current.onEnded();
    if(typeof info?.currentTime==='number'&&typeof info?.duration==='number')callbacks.current.onProgress(storyVideoProgress(info.currentTime,info.duration));
   }
  };
  window.addEventListener('message',listen);
  const handshake=setInterval(()=>{if(embed.kind==='youtube'){send(JSON.stringify({event:'listening',id:'story'}));command('addEventListener',['onStateChange']);command('addEventListener',['onError'])}},500);
  const timeout=setTimeout(()=>{if(embed.kind==='youtube'&&!ready)setFailed(true)},15000);
  return ()=>{window.removeEventListener('message',listen);clearInterval(handshake);clearTimeout(timeout)};
 },[embed.url,embed.kind,started,failed]);
 useEffect(()=>{if(started&&paused&&embed.kind==='youtube')command('pauseVideo')},[paused,started,embed.kind]);
 return <div className="sw-story-embed">
  {!started&&!failed?<button className="sw-secondary" onClick={()=>setStarted(true)}>▶ {t('Play video')}</button>:failed?<p>{t('Preview unavailable; the link will still work.')}</p>:paused&&embed.kind==='peertube'?null:<iframe ref={frame} src={url.href} title={t('Embedded video')} referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen onError={()=>setFailed(true)}/>}
  <a href={embed.source} target="_blank" rel="noopener noreferrer">{t('Open original video')} ↗</a>
 </div>;
}
