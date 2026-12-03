/** Auditable, revocable browser sessions, distinct from WebAuthn credentials.
 * A synced passkey may authenticate multiple browser sessions. Session IDs are
 * random, carried only inside signed HttpOnly cookies and never sent to client.
 */
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,mkdirSync,renameSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import type {IncomingMessage} from 'node:http';
import {ROOT} from './multi-store.js';

export type SessionRecord={
 id:string;userId:string;provider:string;credentialId?:string;
 name:string;client:string;createdAt:string;lastSeenAt:string;expiresAt:number;
 legacyHash?:string;revokedAt?:string;
};
const path=join(ROOT,'shared','device-sessions.json');
const LIMIT=1500;
const IDLE_MS=7*86400_000;
function usable(x:SessionRecord,now=Date.now()){return !x.revokedAt&&x.expiresAt>now&&now-Date.parse(x.lastSeenAt)<IDLE_MS}
let saved:SessionRecord[]|null=null;
function store():SessionRecord[]{
 if(saved&&process.env.SERVICE_ROLE!=='messaging')return saved;
 try{
  const parsed=JSON.parse(readFileSync(path,'utf8'));
  if(!Array.isArray(parsed?.sessions))throw Error('Invalid device session storage');
  saved=parsed.sessions as SessionRecord[];
 }catch(e){
  if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;
  saved=[];
 }
 return saved!;
}
function persist(){
 const records=store();
 mkdirSync(dirname(path),{recursive:true,mode:0o700});
 const temp=path+'.'+process.pid+'.'+randomBytes(6).toString('hex')+'.tmp';
 writeFileSync(temp,JSON.stringify({version:1,sessions:records},null,2),{mode:0o600,flag:'wx'});
 renameSync(temp,path);
}
export function clientSummary(agent:string|undefined){
 const ua=String(agent||'').slice(0,600);
 const os=/Android/i.test(ua)?'Android':/iPhone/i.test(ua)?'iPhone':/iPad/i.test(ua)?'iPad':/Mac OS X/i.test(ua)?'Mac':/Windows/i.test(ua)?'Windows':/Linux/i.test(ua)?'Linux':'Device';
 const browser=/Edg\//i.test(ua)?'Edge':/Firefox\//i.test(ua)?'Firefox':/Chrome\//i.test(ua)?'Chrome':/Safari\//i.test(ua)?'Safari':'Browser';
 return os+' · '+browser;
}
export function newSession(userId:string,provider:string,req:IncomingMessage,expiresAt:number,credentialId?:string,legacyHash?:string):SessionRecord{
 const records=store(),now=new Date().toISOString();
 const client=clientSummary(req.headers['user-agent']);
 const record:SessionRecord={
  id:randomBytes(24).toString('base64url'),userId,provider,credentialId,
  name:client,client,createdAt:now,lastSeenAt:now,expiresAt,...(legacyHash?{legacyHash}:{})
 };
 // Keep revoked sessions to prevent a revoked legacy cookie from re-registering.
 records.push(record);
 if(records.length>LIMIT){
  const disposable=records.filter(x=>x.expiresAt<Date.now()-30*86400_000);
  for(const old of disposable){
   const index=records.indexOf(old);if(index>=0)records.splice(index,1);
   if(records.length<=LIMIT)break;
  }
  if(records.length>LIMIT){records.pop();throw Error('Device session limit reached. Revoke an old session before signing in.')}
 }
 try{persist()}catch(e){records.pop();throw e}
 return record;
}
export function legacySession(userId:string,token:string,provider:string,req:IncomingMessage,expiresAt:number,credentialId?:string):SessionRecord|null{
 const hash=createHash('sha256').update(token).digest('hex');
 const old=store().find(x=>x.legacyHash===hash);
 if(old)return old.userId!==userId?null:activeSession(userId,old.id);
 return newSession(userId,provider,req,expiresAt,credentialId,hash);
}
export function activeSession(userId:string,id:string):SessionRecord|null{
 if(!/^[a-zA-Z0-9_-]{32}$/.test(id))return null;
 const record=store().find(x=>x.id===id&&x.userId===userId);
 if(!record||!usable(record))return null;
 const now=Date.now();
 if(now-Date.parse(record.lastSeenAt)>30*60_000){
  record.lastSeenAt=new Date(now).toISOString();
  persist();
 }
 return record;
}
export function listSessions(userId:string,currentId?:string){
 return store().filter(x=>x.userId===userId&&usable(x))
  .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))
  .map(x=>({id:x.id,name:x.name,client:x.client,provider:x.provider,
    createdAt:x.createdAt,lastSeenAt:x.lastSeenAt,current:x.id===currentId,
    usesPasskey:!!x.credentialId}));
}
export function renameSession(userId:string,id:string,name:string){
 const trimmed=name.trim();
 if(!trimmed||trimmed.length>60)throw Error('Choose a session name of at most 60 characters');
 const record=activeSession(userId,id);
 if(!record)throw Error('Active session not found');
 const old=record.name;record.name=trimmed;
 try{persist()}catch(e){record.name=old;throw e}
 return {id:record.id,name:trimmed};
}
export function revokeSession(userId:string,id:string,currentId?:string){
 if(id===currentId)throw Error('You cannot revoke the session you are using. Sign out instead.');
 const record=activeSession(userId,id);
 if(!record)throw Error('Session not found');
 record.revokedAt=new Date().toISOString();
 try{persist()}catch(e){delete record.revokedAt;throw e}
 return true;
}
export function revokeCurrentSession(userId:string,id?:string){
 if(!id)return;
 const record=activeSession(userId,id);
 if(record){record.revokedAt=new Date().toISOString();persist()}
}

export function revokeCredentialSessions(userId:string,credentialId:string){const records=store().filter(x=>x.userId===userId&&x.credentialId===credentialId&&!x.revokedAt);for(const r of records)r.revokedAt=new Date().toISOString();if(records.length)persist()}
export function revokeOtherSessions(userId:string,currentId:string){const records=store().filter(x=>x.userId===userId&&x.id!==currentId&&!x.revokedAt);for(const r of records)r.revokedAt=new Date().toISOString();if(records.length)persist();return records.length}

// Short-lived, one-use authorization; never persisted or inherited by another browser.
const confirmations=new Map<string,number>();
export function confirmSensitiveAction(userId:string,id:string){if(!activeSession(userId,id))throw Error('Session expired');const now=Date.now();for(const [key,until] of confirmations)if(until<=now)confirmations.delete(key);if(confirmations.size>=1500)throw Error('Too many confirmations');confirmations.set(id,now+120000)}
export function consumeSensitiveAction(userId:string,id?:string){if(!id||!activeSession(userId,id))return false;const until=confirmations.get(id)||0;confirmations.delete(id);return until>Date.now()}

export function pushSessionValid(userId:string,id:string){const record=store().find(x=>x.id===id&&x.userId===userId);return !!record&&usable(record)}

export function deleteDemoSessions(id:string){const records=store();for(let i=records.length-1;i>=0;i--)if(records[i].userId===id)records.splice(i,1);persist()}
