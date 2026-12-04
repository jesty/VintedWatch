import React,{useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import type {Stats,SocialPerson} from '../../model/types';
import {t} from '../../shared/i18n';
import {localPublicProfile,profilePath} from '../../shared/navigation';
import {api} from '../../api/client';
export function SocialCounters({initial,refresh}:{initial?:Stats;refresh:()=>Promise<unknown>}){
 const [stats,setStats]=useState<Stats|undefined>(initial);
 const [kind,setKind]=useState<'followers'|'following'|null>(null);
 const [menuPerson,setMenuPerson]=useState<string|null>(null);
 const [menuAnchor,setMenuAnchor]=useState<{right:number;top:number;bottom:number}|null>(null);
 useEffect(()=>{if(!menuPerson)return;const close=()=>setMenuPerson(null);const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};window.addEventListener('resize',close);window.addEventListener('scroll',close,true);window.addEventListener('keydown',key);return()=>{window.removeEventListener('resize',close);window.removeEventListener('scroll',close,true);window.removeEventListener('keydown',key)}},[menuPerson]);
 const [people,setPeople]=useState<SocialPerson[]>([]);
 const [total,setTotal]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState('');
 const update=()=>api<Stats>('stats').then(setStats);
 useEffect(()=>{setStats(initial)},[initial]);
 useEffect(()=>{void update().catch(()=>{});const timer=setInterval(()=>void update().catch(()=>{}),15000);return()=>clearInterval(timer)},[]);
 async function list(which:'followers'|'following',offset=0){setBusy(true);setError('');try{const result=await api<{profiles:SocialPerson[];total:number}>(which+'?offset='+offset);setPeople(old=>offset?[...old,...result.profiles]:result.profiles);setTotal(result.total)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 function open(which:'followers'|'following'){setKind(which);setMenuPerson(null);setQuery('');setPeople([]);void list(which)}
 async function toggle(person:SocialPerson){if(busy)return;setMenuPerson(null);setBusy(true);try{await (person.isFollowing?api('follow/'+person.id,'DELETE'):api('follow','POST',{userId:person.id}));await update();await refresh();if(kind)await list(kind)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <div style={{width:'100%',minWidth:0}}>
  <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:4,alignItems:'center',margin:'12px 0',textAlign:'center'}}>
   <button type="button" style={{whiteSpace:'nowrap',minWidth:0,padding:'6px 2px',fontSize:'clamp(11px,3vw,14px)'}} onClick={()=>open('followers')}><b>{stats?.followers??'–'}</b> {t('Followers')}</button>
   <button type="button" style={{whiteSpace:'nowrap',minWidth:0,padding:'6px 2px',fontSize:'clamp(11px,3vw,14px)'}} onClick={()=>open('following')}><b>{stats?.following??'–'}</b> {t('Following')}</button>
   <span style={{whiteSpace:'nowrap',fontSize:'clamp(10px,2.7vw,13px)'}}><b>{stats?.reads24h??'–'}</b> {t('Feed reads / 24h')}</span>
  </div>
  {kind&&<section className="sw-card" style={{width:'100%',boxSizing:'border-box',minWidth:0,overflow:'visible'}}>
   <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}><h3 style={{margin:0,lineHeight:1.25,alignSelf:'center'}}>{t(kind==='followers'?'Followers':'Following')} ({total})</h3><button type="button" aria-label={t('Close')} title={t('Close')} onClick={()=>{setKind(null);setMenuPerson(null)}} style={{display:'inline-flex',alignItems:'center',justifyContent:'center',alignSelf:'center',flexShrink:0,width:36,height:36,minHeight:36,boxSizing:'border-box',margin:0,padding:0,fontSize:24,lineHeight:1,background:'transparent',border:'none',boxShadow:'none',color:'var(--ink)'}}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
   <input type="search" style={{width:'100%',boxSizing:'border-box',margin:'10px 0'}} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Search by name or URL')}/>
   {error&&<p role="alert">{error}</p>}
   {people.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())).map(p=><div key={p.id} style={{display:'flex',alignItems:'center',gap:8,padding:'8px 0',minWidth:0}}>
    <a href={localPublicProfile(p.url)?profilePath(p.url):p.url} target={localPublicProfile(p.url)?undefined:"_blank"} rel={localPublicProfile(p.url)?undefined:"noopener noreferrer"} style={{display:'flex',alignItems:'center',gap:10,flex:1,minWidth:0,textDecoration:'none'}}>{p.avatar?<img src={p.avatar} alt="" style={{width:36,height:36,borderRadius:'50%',objectFit:'cover',flexShrink:0}}/>:<span aria-hidden="true" style={{width:36,height:36,borderRadius:'50%',display:'grid',placeItems:'center',background:'rgba(128,128,128,.15)',flexShrink:0}}>{p.name.slice(0,2).toUpperCase()}</span>}<span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{p.name}</span></a>
    <div style={{position:'relative',flexShrink:0}}><button type="button" aria-label={t('Actions')+' · '+p.name} aria-expanded={menuPerson===p.id} onClick={e=>{const rect=e.currentTarget.getBoundingClientRect();setMenuAnchor({right:Math.max(8,window.innerWidth-rect.right),top:rect.bottom+4,bottom:window.innerHeight-rect.top+4});setMenuPerson(old=>old===p.id?null:p.id)}} style={{fontSize:24,lineHeight:1,padding:'6px 10px',background:'transparent',border:'none',boxShadow:'none',color:'var(--ink)'}}>⋮</button>{menuPerson===p.id&&menuAnchor&&createPortal(<><div aria-hidden="true" onClick={()=>setMenuPerson(null)} style={{position:'fixed',inset:0,zIndex:11000,background:'transparent'}}/><nav className="sw-globalmenu" aria-label={t('Actions')+' · '+p.name} style={{position:'fixed',right:Math.min(menuAnchor.right,Math.max(8,window.innerWidth-285)),...(menuAnchor.top+80<=window.innerHeight?{top:menuAnchor.top,bottom:'auto'}:{top:'auto',bottom:menuAnchor.bottom}),zIndex:11001}}><button type="button" disabled={busy} onClick={()=>void toggle(p)}>{t(p.isFollowing?'Unfollow':'Follow')}</button></nav></>,document.body)}</div>
   </div>)}
   {people.length<total&&<button type="button" disabled={busy} onClick={()=>void list(kind,people.length)}>{t('Load more')}</button>}
  </section>}
 </div>
}

