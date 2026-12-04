import {randomUUID} from 'node:crypto';
import {personalContentDigest,type PersonalActivity} from './personal-proof.js';
import {enforcePersonalActivity,type PersonalEnvelope} from './personal-enforcement.js';

export type PersonalPublication={id:string;type:'post'|'story';title:string;text:string;image:string|null;link:string|null;mediaKind?:string;images?:string[];storyDesign?:unknown;ageRating?:number;aiGenerated?:boolean;adv?:boolean;adProviderId?:string;personalActivityId?:string};
// Fixed field order, and recursively sorted object keys for validated story designs.
function canonical(value:unknown):unknown{
 if(Array.isArray(value))return value.map(canonical);
 if(value!==null&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,canonical(v)]));
 return value;
}
export function publicationContentDigest(p:PersonalPublication,operation:'create'|'delete'){
 return personalContentDigest(Buffer.from(JSON.stringify(['ownsfera:publication:v1',operation,p.id,p.type,p.title,p.text,p.image,p.link,p.mediaKind??'image',p.images??[],canonical(p.storyDesign??null),p.ageRating??null,p.aiGenerated===true,p.adv===true,p.adProviderId??null]),'utf8'));
}
// A shared link is an additional policy category, not an alternative to the
// publication category. A single proof binds the actual publication payload.
export function publicationIsShare(p:PersonalPublication){return !!p.link}
export async function enforcePublication<T>(actor:string,p:PersonalPublication,operation:'create'|'delete',proof:PersonalEnvelope|undefined,apply:(activityId:string)=>T){
 const a=proof?.activity,now=Date.now();
 const expected:PersonalActivity={version:1,actor,kind:p.type,operation:operation==='delete'&&p.personalActivityId?'delete':'create',activityId:a?.activityId??randomUUID(),target:actor+'post/'+p.id,audience:'public',contentDigest:publicationContentDigest(p,operation),originalId:operation==='delete'?p.personalActivityId??null:null,nonce:a?.nonce??randomUUID(),issuedAt:a?.issuedAt??now,expiresAt:a?.expiresAt??now+120000};
 return enforcePersonalActivity(expected,actor,proof,()=>apply(expected.activityId),publicationIsShare(p)?['share']:[]);
}
