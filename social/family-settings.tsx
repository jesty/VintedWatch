import React,{useEffect,useState} from 'react';
type Member={id:string;name:string;role:'admin'|'adult'|'minor';pending:boolean};
type State={instanceAdmin:boolean;restricted?:boolean;profiles:{id:string;name:string}[];family:null|{id:string;name:string;role:string;members:Member[]}};
export default function FamilySettings({t}:{t:(s:string)=>string}){
 const [state,setState]=useState<State|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[name,setName]=useState(''),[profile,setProfile]=useState(''),[member,setMember]=useState(''),[role,setRole]=useState('adult');
 const call=async(path='',input?:object)=>{const response=await fetch('/api/family'+path,{method:input?'POST':'GET',headers:{'Content-Type':'application/json'},body:input?JSON.stringify(input):undefined,cache:'no-store'});const value=await response.json();if(!response.ok)throw Error(value.error||'Request failed');setState(value)};
 useEffect(()=>{void call().catch(e=>setError(e.message))},[]);
 const action=async(path:string,input:object,clear:()=>void=()=>{})=>{if(busy)return;setBusy(true);setError('');try{await call(path,input);clear()}catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 return <div className="sw-family"><div className="sw-card">
 <h2>{t('Your profiles')}</h2>{error&&<p className="sw-error" role="alert">{t(error)}</p>}
 {!state?<p>{t('Loading timeline…')}</p>:<>{state.profiles.map(p=><div className="sw-family-row" key={p.id}><strong>{p.name}</strong>{p.id===window.__VW_ACCOUNT_ID__?<small>{t('Current profile')}</small>:<a className="sw-secondary" href={'/social?profile='+encodeURIComponent(p.id)}>{t('Switch profile')}</a>}</div>)}
 {!state.restricted&&<form className="sw-form" onSubmit={e=>{e.preventDefault();void action('/profile',{name:profile},()=>setProfile(''))}}><label>{t('New profile')}<input value={profile} onChange={e=>setProfile(e.target.value)} required maxLength={80}/></label><button className="sw-primary" disabled={busy}>{t('Create profile')}</button></form>}</>}
 </div>
 {state&&!state.restricted&&<div className="sw-card"><h2>{state.family?.name||t('Family')}</h2>{!state.family?<form className="sw-form" onSubmit={e=>{e.preventDefault();void action('/create',{name},()=>setName(''))}}><label>{t('Family name')}<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} required/></label><button className="sw-primary" disabled={busy}>{t('Create family')}</button></form>:<>
 {state.family.members.map(m=><div className="sw-family-row" key={m.id}><strong>{m.name}</strong><small>{t(m.role==='admin'?'Administrator':m.role==='minor'?'Minor':'Adult')}{m.pending?' · '+t('Awaiting device pairing'):''}</small></div>)}
 {state.family.role==='admin'&&state.instanceAdmin&&<form className="sw-form" onSubmit={e=>{e.preventDefault();void action('/invite',{name:member,role},()=>setMember(''))}}><label>{t('Member name')}<input value={member} onChange={e=>setMember(e.target.value)} maxLength={80} required/></label><label>{t('Role')}<select value={role} onChange={e=>setRole(e.target.value)}><option value="adult">{t('Adult')}</option><option value="minor">{t('Minor')}</option></select></label><button className="sw-primary" disabled={busy}>{t('Authorize new member')}</button><p>{t('On the new device choose Add this device. Approve its QR code from Devices and select the new member.')}</p><a href="/social/devices">{t('Devices')}</a></form>}
 {state.family.role==='adult'&&<button className="sw-secondary" disabled={busy} onClick={()=>{if(confirm(t('Leave family? Your data and passkeys will stay yours.')))void action('/leave',{})}}>{t('Leave family')}</button>}
 </>}</div>}</div>
}
