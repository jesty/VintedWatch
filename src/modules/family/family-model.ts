/** Pure authorization model. Authentication principals own profiles; family membership
 * never grants access to another adult's private profile data. */
export type Role='admin'|'adult'|'minor';
export type Member={principalId:string;role:Role};
export type Family={id:string;name:string;members:Member[]};
export type Profile={id:string;principalId:string;name:string};
export type FamilyState={version:1;instanceAdmin:string|null;principals:string[];families:Family[];profiles:Profile[]};
const valid=(id:string)=>/^u_[a-f0-9]{40}$/.test(id);
const requireId=(id:string)=>{if(!valid(id))throw Error('Invalid account identifier')};
const label=(s:string)=>{const value=s.trim();if(!value||value.length>80)throw Error('Invalid name');return value};
export function emptyFamilyState():FamilyState{return {version:1,instanceAdmin:null,principals:[],families:[],profiles:[]}}
export function bootstrap(state:FamilyState,principalId:string):FamilyState{
 requireId(principalId);
 if(state.instanceAdmin)throw Error('Instance administrator already configured');
 return {...state,instanceAdmin:principalId,principals:[...new Set([...state.principals,principalId])]};
}
export function authorizePrincipal(state:FamilyState,actor:string,principalId:string):FamilyState{
 requireId(principalId);
 if(actor!==state.instanceAdmin)throw Error('Only the instance administrator may authorize new accounts');
 if(state.principals.includes(principalId))throw Error('Account already exists');
 return {...state,principals:[...state.principals,principalId]};
}
export function createFamily(state:FamilyState,actor:string,id:string,name:string):FamilyState{
 if(!state.principals.includes(actor))throw Error('Account not authorized');
 if(state.families.some(f=>f.id===id||f.members.some(m=>m.principalId===actor)))throw Error('Family already exists');
 return {...state,families:[...state.families,{id,name:label(name),members:[{principalId:actor,role:'admin'}]}]};
}
export function addMember(state:FamilyState,actor:string,familyId:string,principalId:string,role:'adult'|'minor'):FamilyState{
 const family=state.families.find(f=>f.id===familyId);
 if(!family?.members.some(m=>m.principalId===actor&&m.role==='admin'))throw Error('Family administrator required');
 if(!state.principals.includes(principalId))throw Error('Account not authorized by instance administrator');
 if(role!=='adult'&&role!=='minor')throw Error('Invalid member role');
 if(state.families.some(f=>f.members.some(m=>m.principalId===principalId)))throw Error('Account already belongs to a family');
 return {...state,families:state.families.map(f=>f.id===familyId?{...f,members:[...f.members,{principalId,role}]}:f)};
}
export function leaveFamily(state:FamilyState,actor:string,familyId:string):FamilyState{
 const family=state.families.find(f=>f.id===familyId);
 if(!family?.members.some(m=>m.principalId===actor&&m.role==='adult'))throw Error('Only adult members may leave independently');
 return {...state,families:state.families.map(f=>f.id===familyId?{...f,members:f.members.filter(m=>m.principalId!==actor)}:f)};
}
export function createProfile(state:FamilyState,actor:string,id:string,name:string):FamilyState{
 requireId(id);
 if(!state.principals.includes(actor))throw Error('Account not authorized');
 if(state.principals.includes(id)||state.profiles.some(p=>p.id===id))throw Error('Profile already exists');
 return {...state,profiles:[...state.profiles,{id,principalId:actor,name:label(name)}]};
}
export function accessibleProfiles(state:FamilyState,principalId:string):string[]{
 // Existing primary account remains its own data profile. No admin bypass.
 return [principalId,...state.profiles.filter(p=>p.principalId===principalId).map(p=>p.id)];
}
export function canAccessProfile(state:FamilyState,principalId:string,profileId:string):boolean{
 return valid(principalId)&&valid(profileId)&&accessibleProfiles(state,principalId).includes(profileId);
}
