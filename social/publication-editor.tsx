import React,{useEffect,useRef,useState} from 'react';
import {MAX_POST_IMAGES,MAX_STORY_SECONDS,type StoryDesign,type StoryLayer} from '../src/publication-design';
type Translate=(s:string)=>string;
export function Gallery({images,t}:{images:string[];t:Translate}){
 const rail=useRef<HTMLDivElement>(null),[index,setIndex]=useState(0);
 const move=(n:number)=>{const el=rail.current;if(el)el.scrollTo({left:el.clientWidth*n,behavior:'smooth'})};
 return <div className="sw-publication-gallery"><div className="sw-auction-rail" ref={rail} onScroll={e=>{const el=e.currentTarget;setIndex(Math.max(0,Math.min(images.length-1,Math.round(el.scrollLeft/(el.clientWidth||1)))))}}>{images.map((image,i)=><div className="sw-auction-slide" key={image+i}><img src={image} alt={t('Photo')+' '+(i+1)} loading="lazy"/></div>)}</div>{images.length>1&&<div className="sw-auction-controls"><button type="button" disabled={index===0} onClick={()=>move(index-1)} aria-label={t('Previous')}>‹</button><span aria-live="polite">{index+1} / {images.length}</span><button type="button" disabled={index===images.length-1} onClick={()=>move(index+1)} aria-label={t('Next')}>›</button></div>}</div>
}
export function GalleryDraft({files,onChange,onEdit,t,prepare}:{files:File[];onChange:(f:File[])=>void;onEdit:(i:number)=>void;t:Translate;prepare:(f:File)=>Promise<File>}){
 return <div className="sw-gallery-draft">{files.map((file,i)=><DraftPhoto key={i} file={file} index={i} count={files.length} t={t} prepare={prepare} onEdit={()=>onEdit(i)} onRemove={()=>onChange(files.filter((_,n)=>n!==i))} onMove={delta=>{const copy=[...files];[copy[i],copy[i+delta]]=[copy[i+delta],copy[i]];onChange(copy)}}/>)}<p className="sw-hint">{files.length} / {MAX_POST_IMAGES}</p></div>
}
function DraftPhoto({file,index,count,t,onEdit,onRemove,onMove,prepare}:{file:File;index:number;count:number;t:Translate;onEdit:()=>void;onRemove:()=>void;onMove:(d:number)=>void;prepare:(f:File)=>Promise<File>}){
 const [url,setUrl]=useState<string|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{let cancelled=false;setUrl(null);setFailed(false);void prepare(file).then(photo=>{const reader=new FileReader();reader.onload=()=>{if(!cancelled&&typeof reader.result==='string')setUrl(reader.result)};reader.onerror=()=>{if(!cancelled)setFailed(true)};reader.readAsDataURL(photo)}).catch(()=>{if(!cancelled)setFailed(true)});return()=>{cancelled=true}},[file,prepare]);
 return <div className="sw-draft-photo"><div>{url?<img src={url} alt={t('Photo')+' '+(index+1)}/>:<p>{t(failed?'Unable to open this photo.':'Preparing attachment…')}</p>}<span>{index+1}</span><button type="button" onClick={onRemove} aria-label={t('Remove photo')}>✕</button></div><div className="sw-draft-photo-actions"><button type="button" disabled={!index} onClick={()=>onMove(-1)} aria-label={t('Previous')}>←</button><button type="button" onClick={onEdit}>{t('Edit photo')}</button><button type="button" disabled={index===count-1} onClick={()=>onMove(1)} aria-label={t('Next')}>→</button></div></div>
}
export function StoryArt({design,src,video=false,editing=false,play=false,onMove,onSelect,selected,onEnded}:{design:StoryDesign;src?:string|null;video?:boolean;editing?:boolean;play?:boolean;onMove?:(id:string,x:number,y:number)=>void;onSelect?:(id:string)=>void;selected?:string|null;onEnded?:()=>void}){
 const frame=useRef<HTMLDivElement>(null),drag=useRef<{id:string;dx:number;dy:number}|null>(null);
 return <div className={'sw-story-art'+(editing?' sw-story-art-edit':'')} ref={frame} style={{background:design.background}}>
 {src&&(video?<video key={src} src={src} playsInline muted={play||editing} autoPlay={play} loop={editing} controls={!play} preload="metadata" onEnded={onEnded}/>:<img src={src} alt=""/>)}
 {design.layers.map(l=><span key={l.id} className={'sw-story-layer'+(selected===l.id?' selected':'')} style={{left:l.x+'%',top:l.y+'%',fontSize:l.size+'cqw',color:l.color}} onPointerDown={editing?e=>{const rect=frame.current?.getBoundingClientRect();if(!rect)return;onSelect?.(l.id);drag.current={id:l.id,dx:l.x-100*(e.clientX-rect.left)/rect.width,dy:l.y-100*(e.clientY-rect.top)/rect.height};e.currentTarget.setPointerCapture(e.pointerId)}:undefined} onPointerMove={editing?e=>{const d=drag.current;if(d?.id!==l.id||!frame.current)return;const rect=frame.current.getBoundingClientRect();onMove?.(l.id,Math.max(5,Math.min(95,100*(e.clientX-rect.left)/rect.width+d.dx)),Math.max(5,Math.min(95,100*(e.clientY-rect.top)/rect.height+d.dy)))}:undefined} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>{l.text}</span>)}
 </div>
}
export function StoryComposer({design,onChange,file,preview,onRemove,onEdit,t}:{design:StoryDesign;onChange:(d:StoryDesign)=>void;file:File|null;preview:string|null;onRemove:()=>void;onEdit:()=>void;t:Translate}){
 const [selected,setSelected]=useState<string|null>(null),[text,setText]=useState('');
 const layer=design.layers.find(l=>l.id===selected);
 const update=(id:string,patch:Partial<StoryLayer>)=>onChange({...design,layers:design.layers.map(l=>l.id===id?{...l,...patch}:l)});
 const add=(value:string)=>{if(!value.trim()||design.layers.length>=12)return;const id=crypto.randomUUID();onChange({...design,layers:[...design.layers,{id,text:value.trim().slice(0,200),x:50,y:45,size:8,color:'#ffffff'}]});setSelected(id);setText('')};
 return <div className="sw-story-composer"><StoryArt design={design} src={preview} video={file?.type.startsWith('video/')} editing selected={selected} onSelect={setSelected} onMove={(id,x,y)=>update(id,{x,y})}/>
 <div className="sw-story-tools"><label>{t('Background color')}<input type="color" value={design.background} onChange={e=>onChange({...design,background:e.target.value})}/></label>
 {file&&<button type="button" className="sw-secondary" onClick={onRemove}>{t('Remove media')}</button>}{file?.type.startsWith('image/')&&<button type="button" className="sw-secondary" onClick={onEdit}>{t('Edit photo')}</button>}
 <label>{t('Add text')}<input value={text} maxLength={200} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add(text)}}}/></label><button type="button" className="sw-secondary" disabled={!text.trim()||design.layers.length>=12} onClick={()=>add(text)}>{t('Add text')}</button>
 <div className="sw-emoji-picker">{['❤️','😍','😂','🔥','✨','🎉','😎','👍','🌈','💯','🌟','🥰'].map(emoji=><button type="button" key={emoji} disabled={design.layers.length>=12} onClick={()=>add(emoji)} aria-label={emoji}>{emoji}</button>)}</div>
 {design.layers.length>0&&<label>{t('Select overlay')}<select value={selected||''} onChange={e=>setSelected(e.target.value||null)}><option value="">—</option>{design.layers.map(l=><option key={l.id} value={l.id}>{l.text.slice(0,30)}</option>)}</select></label>}
 {layer&&<div className="sw-layer-tools"><label>{t('Text')}<textarea value={layer.text} maxLength={200} onChange={e=>update(layer.id,{text:e.target.value})}/></label><label>{t('Text color')}<input type="color" value={layer.color} onChange={e=>update(layer.id,{color:e.target.value})}/></label><label>{t('Text size')}<input type="range" min="3" max="18" step=".5" value={layer.size} onChange={e=>update(layer.id,{size:Number(e.target.value)})}/></label><button type="button" className="sw-secondary" onClick={()=>{onChange({...design,layers:design.layers.filter(l=>l.id!==selected)});setSelected(null)}}>{t('Remove overlay')}</button></div>}
 <p className="sw-hint">{t('Drag text and emojis to position them.')}</p></div></div>
}
export async function storyVideoDuration(file:File):Promise<number>{
 const url=URL.createObjectURL(file);const video=document.createElement('video');video.preload='metadata';video.muted=true;
 try{return await new Promise<number>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Unable to read video')),10000);video.onloadedmetadata=()=>{clearTimeout(timer);const d=video.duration;if(!Number.isFinite(d)||d<=0||d>MAX_STORY_SECONDS)reject(Error('Story video must be 30 seconds or shorter'));else resolve(d)};video.onerror=()=>{clearTimeout(timer);reject(Error('Unable to read video'))};video.src=url})}
 finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
}
