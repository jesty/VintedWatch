import React,{useEffect,useState} from 'react';
type Api=<T=any>(path:string,method?:string,body?:unknown)=>Promise<T>;
type Translate=(s:string)=>string;
export type ReactionSummary={counts:Record<string,number>;total:number;mine:string|null;disabled?:boolean};
const options=[['Like','👍'],['❤️','❤️'],['😂','😂'],['😮','😮'],['😢','😢'],['😡','😡']];
type Pending={post:string;resolve:(v:ReactionSummary|undefined)=>void};
let pending:Pending[]=[],scheduled=false;
function request(post:string,api:Api){return new Promise<ReactionSummary|undefined>(resolve=>{pending.push({post,resolve});if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;const batch=pending;pending=[];for(let i=0;i<batch.length;i+=40){const group=batch.slice(i,i+40);void api<{results:Record<string,ReactionSummary>}>('reactions','POST',{operation:'list',posts:group.map(p=>p.post)}).then(r=>group.forEach(p=>p.resolve(r.results[p.post]))).catch(()=>group.forEach(p=>p.resolve(undefined)))}})})}
export function ReactionButton({post,api,t,onOpen}:{post:string;api:Api;t:Translate;onOpen?:(v:boolean)=>void}){
 const [value,setValue]=useState<ReactionSummary>(),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;setValue(undefined);setOpen(false);setError('');void request(post,api).then(v=>{if(active)setValue(v)});return()=>{active=false;onOpen?.(false)}},[post,api]);
 const choose=async(next:string|null)=>{setBusy(true);setOpen(false);onOpen?.(false);setError('');try{const r=await api<{results:Record<string,ReactionSummary>}>('reactions','POST',{operation:'set',post,value:next});setValue(r.results[post])}catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 if(value?.disabled&&!value.mine)return null;
 return <span className="sw-reactions" onClick={e=>e.stopPropagation()}><button type="button" className={'sw-share-button'+(value?.mine?' sw-reacted':'')} disabled={busy||!!value?.disabled&&!value.mine} title={t('Like')} aria-label={t('Like')+' '+(value?.total||0)} aria-pressed={!!value?.mine} onClick={()=>void choose(value?.mine?null:'Like')}><span aria-hidden="true">{options.find(o=>o[0]===value?.mine)?.[1]||'👍'}</span><span>{value?.total||0}</span></button>{!value?.disabled&&<button type="button" className="sw-reaction-expand" aria-label={t('Reactions')} aria-expanded={open} onClick={()=>{setOpen(!open);onOpen?.(!open)}}>⌄</button>}{open&&<span className="sw-reaction-picker">{options.map(([key,emoji])=><button type="button" key={key} aria-label={key} title={key==='Like'?t('Like'):key} aria-pressed={value?.mine===key} disabled={busy} onClick={()=>void choose(value?.mine===key?null:key)}>{emoji}{value?.counts[key]||''}</button>)}</span>}{error&&<small role="alert">{t(error)}</small>}</span>
}
export function Notifications({api,t,openPost,onUnread}:{api:Api;t:Translate;openPost:(post:string)=>void;onUnread:(n:number)=>void}){
 type Notice={id:string;post:string;kind:string;name:string;preview:string;created:string;seen:number};
 const [items,setItems]=useState<Notice[]>([]),[error,setError]=useState(''),[more,setMore]=useState(false);
 const load=async(offset=0)=>{try{const r=await api<{items:Notice[];unread:number}>('notifications?offset='+offset);setItems(old=>offset?[...old,...r.items]:r.items);setMore(r.items.length===50);onUnread(r.unread)}catch(e){setError((e as Error).message)}};
 useEffect(()=>{void load()},[]);
 const mark=async(id?:string)=>{try{const r=await api<{unread:number}>('notifications/read','POST',id?{id}:{});onUnread(r.unread);setItems(old=>old.map(n=>!id||id===n.id?{...n,seen:1}:n))}catch(e){setError((e as Error).message)}};
 return <section className="sw-card sw-notifications" aria-label={t('Notifications')}><button className="sw-secondary sw-notification-mark-all" onClick={()=>void mark()}>{t('Mark all as read')}</button>{error&&<p role="alert">{error}</p>}{!items.length&&<p>{t('No notifications yet')}</p>}{items.map(n=><button key={n.id} type="button" className={'sw-notification'+(n.seen?'':' unread')} onClick={()=>{void mark(n.id);openPost(n.post)}}><strong>{n.name} · {t(n.kind==='comment'?'Commented on your publication':'Reacted to your publication')}</strong><span>{n.preview==='Like'?'👍':n.preview}</span><small>{new Date(n.created).toLocaleString()}</small></button>)}{more&&<button className="sw-secondary" onClick={()=>void load(items.length)}>{t('Load more')}</button>}</section>
}
