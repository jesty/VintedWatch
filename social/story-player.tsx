import React,{useEffect,useRef,useState} from 'react';
type Embed={kind:'youtube'|'peertube';url:string;source:string};
export default function StoryPlayer({embed,paused,onEnded,t}:{embed:Embed;paused:boolean;onEnded:()=>void;t:(s:string)=>string}){
 const frame=useRef<HTMLIFrameElement>(null),callbacks=useRef({onEnded,paused});
 callbacks.current={onEnded,paused};
 const [failed,setFailed]=useState(false);
 const origin=new URL(embed.url).origin;
 const url=new URL(embed.url);
 if(embed.kind==='youtube'){url.searchParams.set('enablejsapi','1');url.searchParams.set('origin',location.origin);url.searchParams.set('playsinline','1');url.searchParams.set('autoplay','1');url.searchParams.set('mute','1');url.searchParams.set('controls','0')}
 else{url.searchParams.set('api','1');url.searchParams.set('autoplay','1');url.searchParams.set('muted','1');url.searchParams.set('controls','0')}
 const command=(name:string,args:unknown[]=[])=>{
  const target=frame.current?.contentWindow;if(!target)return;
  if(embed.kind==='youtube')target.postMessage(JSON.stringify({event:'command',func:name,args}),origin);
 };
 useEffect(()=>{
  if(failed||embed.kind!=='youtube')return;
  const target=frame.current?.contentWindow;if(!target)return;
  const listen=(e:MessageEvent)=>{
   if(e.origin!==origin||e.source!==target)return;
   let m=e.data;if(typeof m==='string'){try{m=JSON.parse(m)}catch{return}}
   if(!m||typeof m!=='object')return;
   if(m.event==='onReady'||m.event==='infoDelivery'||m.event==='onStateChange'){if(callbacks.current.paused)command('pauseVideo')}
   if(m.event==='onError'){setFailed(true);return}
   if((m.event==='onStateChange'?m.info:m.info?.playerState)===0&&!callbacks.current.paused)callbacks.current.onEnded();
  };
  window.addEventListener('message',listen);
  const handshake=setInterval(()=>{target.postMessage(JSON.stringify({event:'listening',id:'story'}),origin);command('addEventListener',['onStateChange']);command('addEventListener',['onError'])},500);
  return ()=>{window.removeEventListener('message',listen);clearInterval(handshake)};
 },[embed.url,embed.kind,failed]);
 useEffect(()=>{if(embed.kind==='youtube')command(paused?'pauseVideo':'playVideo')},[paused,embed.kind]);
 return <div className="sw-story-embed">
  {failed?<p className="sw-story-video-error">{t('Preview unavailable; the link will still work.')}</p>:paused&&embed.kind==='peertube'?null:<iframe ref={frame} src={url.href} title={t('Embedded video')} referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen onError={()=>setFailed(true)}/>}
 </div>;
}
