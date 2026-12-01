import {randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {ROOT} from './multi-store.js';
import {emptyFamilyState,bootstrap,authorizePrincipal,createFamily,addMember,leaveFamily,createProfile,canAccessProfile,type FamilyState} from './family-model.js';
const file=join(ROOT,'shared','families.json');
type Registry=FamilyState & {names:Record<string,string>;pending:string[]};
let current:Registry|undefined;
const id=()=> 'u_'+randomBytes(20).toString('hex');
const name=(value:unknown)=>{if(typeof value!=='string'||!value.trim()||value.trim().length>80)throw Error('Invalid name');return value.trim()};
function load():Registry{
 if(current)return current;
 try{const x=JSON.parse(readFileSync(file,'utf8'));if(x.version!==1||!Array.isArray(x.principals)||!Array.isArray(x.profiles)||!Array.isArray(x.families)||!Array.isArray(x.pending)||!x.names)throw Error('Invalid family registry');current=x}
 catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;current={...emptyFamilyState(),names:{},pending:[]}}
 return current!;
}
function save(next:Registry){mkdirSync(dirname(file),{recursive:true,mode:0o700});const tmp=file+'.'+randomUUID()+'.tmp';writeFileSync(tmp,JSON.stringify(next),{mode:0o600,flag:'wx'});renameSync(tmp,file);current=next;return next}
export function initializeFamilies(existing:string[]){
 const state=load();const principals=[...new Set([...state.principals,...existing.filter(x=>/^u_[a-f0-9]{40}$/.test(x)&&!state.profiles.some(p=>p.id===x))])];
 const next={...state,principals};
 // The persisted account inventory, never login order, determines sole ownership.
 if(!state.instanceAdmin&&principals.length===1&&!state.pending.includes(principals[0]))save({...next,...bootstrap(next,principals[0])});
 else if(principals.length!==state.principals.length)save(next);
}
export function isPrimaryAccount(principal:string){return !load().profiles.some(p=>p.id===principal)}
export function signupAllowed(){const s=load();return !s.instanceAdmin&&!s.principals.length}
export function claimFirstAccount(principal:string){const s=load();if(!signupAllowed())throw Error('Registration requires administrator approval');save({...s,...bootstrap(s,principal)})}
export function claimExistingAdmin(principal:string,proof:unknown){
 const s=load(),secret=process.env.FAMILY_ADMIN_SETUP_TOKEN||'';
 if(s.instanceAdmin||!s.principals.includes(principal)||secret.length<32||typeof proof!=='string')throw Error('Administrator setup unavailable');
 const a=Buffer.from(secret),b=Buffer.from(proof);if(a.length!==b.length||!timingSafeEqual(a,b))throw Error('Invalid administrator setup token');
 save({...s,...bootstrap(s,principal)});
}
export function profileAllowed(principal:string,profile:string,scope?:string[]){return canAccessProfile(load(),principal,profile)&&(!scope||scope.includes(profile))}
export function allowedProfileScope(principal:string,value:unknown):string[]|undefined{if(value===undefined)return undefined;if(!Array.isArray(value)||!value.length||value.length>100||value.some(x=>typeof x!=='string'||!profileAllowed(principal,x)))throw Error('Invalid profile scope');return [...new Set(value as string[])].sort()}
export function defaultProfile(principal:string,scope?:string[]){const chosen=scope?scope.find(p=>profileAllowed(principal,p,scope)):principal;if(!chosen)throw Error('No authorized profile');return chosen}
export function profileName(principal:string,profile:string,fallback:string){return load().profiles.find(p=>p.id===profile&&p.principalId===principal)?.name||fallback}
export function familyView(principal:string,scope?:string[]){
 const s=load(),family=s.families.find(f=>f.members.some(m=>m.principalId===principal));
 const view={instanceAdmin:s.instanceAdmin===principal,setupRequired:!s.instanceAdmin,profiles:[{id:principal,name:s.names[principal]||'Primary profile'},...s.profiles.filter(p=>p.principalId===principal).map(p=>({id:p.id,name:p.name}))],family:family?{id:family.id,name:family.name,role:family.members.find(m=>m.principalId===principal)!.role,members:family.members.map(m=>({id:m.principalId,name:s.names[m.principalId]||'Family member',role:m.role,pending:s.pending.includes(m.principalId)}))}:null};
 return scope?{...view,restricted:true,instanceAdmin:false,setupRequired:false,family:null,profiles:view.profiles.filter(p=>scope.includes(p.id))}:{...view,restricted:false};
}
export function addOwnProfile(principal:string,value:unknown){const s=load(),profile=id();save({...s,...createProfile(s,principal,profile,name(value))});return profile}
export function makeFamily(principal:string,value:unknown){const s=load();save({...s,...createFamily(s,principal,randomUUID(),name(value))})}
export function departFamily(principal:string){const s=load(),family=s.families.find(f=>f.members.some(m=>m.principalId===principal));if(!family)throw Error('Family not found');save({...s,...leaveFamily(s,principal,family.id)})}
export function inviteMember(actor:string,value:unknown,role:unknown){
 const s=load(),family=s.families.find(f=>f.members.some(m=>m.principalId===actor&&m.role==='admin'));
 if(!family||actor!==s.instanceAdmin)throw Error('Instance and family administrator required');
 if(role!=='adult'&&role!=='minor')throw Error('Invalid member role');
 const principal=id(),display=name(value),authorized=authorizePrincipal(s,actor,principal),next=addMember(authorized,actor,family.id,principal,role);
 save({...s,...next,names:{...s.names,[principal]:display},pending:[...s.pending,principal]});return principal;
}
export function pairingPrincipal(actor:string,target:unknown){
 const s=load();if(target===undefined||target===actor)return {id:actor,name:s.names[actor]||'SecondWatch user'};
 if(typeof target!=='string'||actor!==s.instanceAdmin||!s.pending.includes(target)||!s.families.some(f=>f.members.some(m=>m.principalId===actor&&m.role==='admin')&&f.members.some(m=>m.principalId===target)))throw Error('Account pairing not authorized');
 return {id:target,name:s.names[target]||'Family member'};
}
export function finishFamilyPairing(principal:string){const s=load();if(s.pending.includes(principal))save({...s,pending:s.pending.filter(x=>x!==principal)})}
export function isPendingPrincipal(principal:string){return load().pending.includes(principal)}
