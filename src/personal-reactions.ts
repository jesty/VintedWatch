import {randomUUID,createHash} from 'node:crypto';
import {canonicalPost,type Author} from './comment-federation.js';
import {setReactionInTransaction,type Reaction} from './interactions.js';
import {enforcePersonalActivity,type PersonalEnvelope} from './personal-enforcement.js';
import {personalContentDigest,type PersonalActivity} from './personal-proof.js';
import {database,getRecord,putRecord} from './sqlite-store.js';

type ReactionHead={activityId:string;rowId:string;value:Reaction};
const kind='personal-reaction-head';
const keyFor=(post:string,actor:string)=>createHash('sha256').update(JSON.stringify([post,actor])).digest('hex');
function current(post:string,actor:string){return database().prepare('SELECT id,reaction,updated FROM reactions WHERE post=? AND actor=?').get(post,actor)}
export function personalReactionContext(post:string,actor:string){
 post=canonicalPost(post);
 const row=current(post,actor),head=getRecord<ReactionHead>(kind,keyFor(post,actor));
 return {originalId:row&&head?.rowId===row.id?head.activityId:null,value:row?.reaction??null};
}
export function reactionContentDigest(value:Reaction|null){return personalContentDigest(Buffer.from(JSON.stringify(['ownsfera:reaction:v1',value]),'utf8'))}
// Derive semantic fields from the actual mutation, not the proof. Only the
// client-generated id, nonce and time window are taken from the signed metadata.
export async function applyPersonalReaction(post:string,author:Author,value:Reaction|null,disabled:boolean,proof?:PersonalEnvelope,transport?:{nonce:string;issuer:string;issued:number}){
 post=canonicalPost(post);
 const actor=author.profile,recipient=post.split('/post/')[0]+'/',key=keyFor(post,actor);
 const before=current(post,actor),context=personalReactionContext(post,actor),now=Date.now();
 const operation=context.originalId?(value===null?'undo':'update'):'create';
 const a=proof?.activity;
 const expected:PersonalActivity={version:1,actor,kind:'reaction',operation,activityId:a?.activityId??randomUUID(),target:post,audience:recipient,contentDigest:reactionContentDigest(value),originalId:context.originalId,nonce:a?.nonce??randomUUID(),issuedAt:a?.issuedAt??now,expiresAt:a?.expiresAt??now+120000};
 return enforcePersonalActivity(expected,recipient,proof,()=>{
  const latest=current(post,actor),head=personalReactionContext(post,actor);
  if(latest?.id!==before?.id||latest?.updated!==before?.updated||head.originalId!==context.originalId)throw Error('Reaction changed; retry with current activity');
  if(transport&&latest&&Number(latest.updated)>transport.issued)throw Error('Stale reaction request');
  const result=setReactionInTransaction(post,author,value,disabled,transport?.nonce,transport?.issuer,transport?.issued);
  const row=current(post,actor);
  if(row&&value!==null)putRecord(kind,key,{activityId:expected.activityId,rowId:String(row.id),value} satisfies ReactionHead);
  else database().prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind,key);
  return result;
 });
}
