import {randomUUID} from 'node:crypto';
import {database,transaction,storageReady} from './sqlite-store.js';
import {canonicalPost,digest,type Author} from './comment-federation.js';
export const reactions=['Like','❤️','😂','😮','😢','😡'] as const;
export type Reaction=typeof reactions[number];
export function validReaction(v:unknown):v is Reaction{return reactions.includes(v as Reaction)}
export function reactionEndpoint(post:string){return canonicalPost(post)+'/reactions'}
export function ownerId(post:string){return 'u_'+new URL(canonicalPost(post)).pathname.split('/')[3]}
export function summary(post:string,actor?:string){
 const d=database(),counts:Record<string,number>={};
 for(const r of d.prepare('SELECT reaction,count(*) AS n FROM reactions WHERE post=? GROUP BY reaction').all(post))counts[String(r.reaction)]=Number(r.n);
 const mine=actor?d.prepare('SELECT reaction FROM reactions WHERE post=? AND actor=?').get(post,actor)?.reaction:null;
 return {counts,total:Object.values(counts).reduce((a,b)=>a+b,0),mine:mine??null};
}
export function activity(post:string,actor:string,reaction:Reaction,id:string){return {'@context':'https://www.w3.org/ns/activitystreams',id:reactionEndpoint(post)+'/'+id,type:reaction==='Like'?'Like':'EmojiReact',actor,object:post,...(reaction==='Like'?{}:{content:reaction})}}
export function notify(post:string,kind:'comment'|'reaction',key:string,author:Author|null,preview:string){
 if(!storageReady())return;
 const owner=ownerId(post),actor=author?.profile||'';
 if(actor===post.split('/post/')[0]+'/')return;
 database().prepare('INSERT INTO interaction_notifications(owner,id,post,kind,actor,name,preview,created,seen) VALUES(?,?,?,?,?,?,?,?,0) ON CONFLICT(owner,id) DO UPDATE SET name=excluded.name,preview=excluded.preview,created=excluded.created,seen=0').run(owner,key,post,kind,actor,author?.name||'Anonymous',preview.slice(0,200),new Date().toISOString());
}
export function removeNotice(post:string,key:string){if(storageReady())database().prepare('DELETE FROM interaction_notifications WHERE owner=? AND id=?').run(ownerId(post),key)}
export function setReaction(post:string,author:Author,value:Reaction|null,disabled=false,nonce?:string,issuer?:string,issued?:number){
 return transaction(()=>setReactionInTransaction(post,author,value,disabled,nonce,issuer,issued));
}
// For personal proof enforcement only: caller owns the SQLite transaction.
export function setReactionInTransaction(post:string,author:Author,value:Reaction|null,disabled=false,nonce?:string,issuer?:string,issued?:number){
  const d=database();
  if(nonce){d.prepare('DELETE FROM reaction_nonces WHERE issued<?').run(Date.now()-240000);const r=d.prepare('INSERT OR IGNORE INTO reaction_nonces(id,issued) VALUES(?,?)').run(digest(issuer+':'+nonce),Date.now());if(!r.changes)throw Error('Repeated reaction request')}
  const old=d.prepare('SELECT id,reaction,updated FROM reactions WHERE post=? AND actor=?').get(post,author.profile);
  if(issued&&old&&Number(old.updated)>issued)return summary(post,author.profile);
  const key='reaction:'+digest(post+':'+author.profile);
  if(value===null){d.prepare('DELETE FROM reactions WHERE post=? AND actor=?').run(post,author.profile);removeNotice(post,key);return summary(post,author.profile)}
  if(disabled)throw Error('Reactions disabled');
  if(old?.reaction===value)return summary(post,author.profile);
  const id=randomUUID(),now=issued||Date.now();
  d.prepare('INSERT INTO reactions(post,actor,id,reaction,updated) VALUES(?,?,?,?,?) ON CONFLICT(post,actor) DO UPDATE SET id=excluded.id,reaction=excluded.reaction,updated=excluded.updated').run(post,author.profile,id,value,now);
  notify(post,'reaction',key,author,value);
  return {...summary(post,author.profile),activity:activity(post,author.profile,value,id)};
}
export function notifications(owner:string,offset=0){const d=database();return {items:d.prepare('SELECT id,post,kind,name,preview,created,seen FROM interaction_notifications WHERE owner=? ORDER BY created DESC,id LIMIT 50 OFFSET ?').all(owner,offset),unread:unread(owner)}}
export function unread(owner:string){return storageReady()?Number(database().prepare('SELECT count(*) AS n FROM interaction_notifications WHERE owner=? AND seen=0').get(owner)?.n||0):0}
export function markNotifications(owner:string,id?:string){const d=database();if(id)d.prepare('UPDATE interaction_notifications SET seen=1 WHERE owner=? AND id=?').run(owner,id);else d.prepare('UPDATE interaction_notifications SET seen=1 WHERE owner=?').run(owner)}
export function deletePostInteractions(post:string){if(!storageReady())return;transaction(()=>{const d=database();d.prepare('DELETE FROM reactions WHERE post=?').run(post);d.prepare('DELETE FROM interaction_notifications WHERE post=?').run(post)})}
