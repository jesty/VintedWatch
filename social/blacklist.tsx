import React,{useEffect,useState} from 'react';
type Source={id:string;name:string;url:string;kind:'feed'|'search'};
type Target={id:string;name:string;rules:string[];sources:Source[]};
type T=(s:string)=>string;
const headers=()=>({'Content-Type':'application/json','X-SecondWatch-Profile':window.__VW_ACCOUNT_ID__||''});
export async function blacklistRequest(path:string,method='GET',body?:unknown){
 if(method!=='GET'&&!window.__VW_GUEST_MODE__){const fn=(window as Window & {SW_confirmSensitive?:()=>Promise<void>}).SW_confirmSensitive;if(!fn)throw Error('Passkey confirmation unavailable');await fn()}
 const r=await fetch(path,{method,headers:headers(),body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d;
}
function Rules({rules,editable,t,save}:{rules:string[];editable:boolean;t:T;save:(rules:string[])=>Promise<void>}){
 const [draft,setDraft]=useState(rules.join('\n')),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 useEffect(()=>{setDraft(rules.join('\n'))},[rules]);
 return <form className="sw-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');setSaved(false);try{await save(draft.split(/\r?\n/).map(x=>x.trim()).filter(Boolean));setSaved(true)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}><label>{t('Blocked URLs and domains')}<textarea rows={5} value={draft} disabled={!editable||busy} onChange={e=>{setDraft(e.target.value);setSaved(false)}} placeholder={'example.com\n*.example.org\nhttps://example.net/private/*'}/></label><p className="sw-hint">{t('One rule per line. Use * as a wildcard. A domain also blocks its subdomains.')}</p>{!editable&&<p>{t('Managed by the family administrator')}</p>}{error&&<p className="sw-error" role="alert">{t(error)}</p>}{saved&&<p role="status">{t('Settings saved')}</p>}{editable&&<button className="sw-primary" disabled={busy}>{t('Save blacklist')}</button>}</form>;
}
export default function Blacklist({t}:{t:T}){
 const [personal,setPersonal]=useState<{rules:string[];editable:boolean}|null>(null),[targets,setTargets]=useState<Target[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const admin=Boolean((window as Window & {__VW_INSTANCE_ADMIN__?:boolean}).__VW_INSTANCE_ADMIN__);
 const load=async()=>{setPersonal(await blacklistRequest('/api/blacklist'));if(admin)setTargets((await blacklistRequest('/api/family/controls')).profiles)};
 useEffect(()=>{void load().catch(e=>setError(e.message))},[admin]);
 async function remove(p:Target,s:Source){if(!confirm(t('Remove this followed source?')))return;setBusy(true);setError('');try{await blacklistRequest('/api/family/controls','DELETE',{profileId:p.id,id:s.id,kind:s.kind});await load()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <div>{error&&<p className="sw-error" role="alert">{t(error)}</p>}<section className="sw-card"><h2>{t('Current profile blacklist')}</h2>{personal&&<Rules rules={personal.rules} editable={personal.editable} t={t} save={async rules=>{const d=await blacklistRequest('/api/blacklist','PUT',{rules});setPersonal({...personal,rules:d.rules});if(admin)await load()}}/>}</section>{admin&&<><h2>{t('Parental controls')}</h2>{targets.length===0&&<p>{t('No minor profiles')}</p>}{targets.map(p=><section className="sw-card" key={p.id}><h2>{p.name}</h2><Rules rules={p.rules} editable t={t} save={async rules=>{await blacklistRequest('/api/family/controls','PUT',{profileId:p.id,rules});await load()}}/><h3>{t('Followed')}</h3>{p.sources.length===0&&<p>{t('No followed sources')}</p>}{p.sources.map(s=><div key={s.kind+':'+s.id} className="sw-family-row"><div style={{minWidth:0,overflowWrap:'anywhere'}}><strong>{s.name}</strong><small style={{display:'block'}}>{s.url}</small></div><button className="sw-secondary" disabled={busy} onClick={()=>void remove(p,s)}>{t('Remove')}</button></div>)}</section>)}</>}</div>;
}
