import {randomUUID} from 'node:crypto';
import {enforcePersonalActivity,type PersonalEnvelope} from './personal-enforcement.js';
import {personalContentDigest,type PersonalActivity} from './personal-proof.js';

export function followContentDigest(target:string,operation:'follow'|'unfollow'){
 return personalContentDigest(Buffer.from(JSON.stringify(['ownsfera:follow:v1',target,operation]),'utf8'));
}
export async function enforceFollow<T>(actor:string,target:string,operation:'follow'|'unfollow',originalId:string|null,proof:PersonalEnvelope|undefined,apply:(activityId:string)=>T){
 const a=proof?.activity,now=Date.now();
 const expected:PersonalActivity={version:1,actor,kind:'follow',operation:operation==='unfollow'&&originalId?'undo':'create',activityId:a?.activityId??randomUUID(),target,audience:target,contentDigest:followContentDigest(target,operation),originalId:operation==='unfollow'?originalId:null,nonce:a?.nonce??randomUUID(),issuedAt:a?.issuedAt??now,expiresAt:a?.expiresAt??now+120000};
 return enforcePersonalActivity(expected,target,proof,()=>apply(expected.activityId));
}
