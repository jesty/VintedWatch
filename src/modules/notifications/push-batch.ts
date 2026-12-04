export const PUSH_INTERVALS=[0,5,15,30,60] as const;
export type PushInterval=typeof PUSH_INTERVALS[number];
export function pushInterval(value:unknown):PushInterval{if(typeof value!=='number'||!PUSH_INTERVALS.includes(value as PushInterval))throw Error('Invalid push frequency');return value as PushInterval}
export type PushEvent={key:string;name:string;count:number;kind:'feed'|'watch'|'comment'|'reaction';post?:string};
export type PushBatch={first:number;events:PushEvent[];retryAt?:number};
export function appendPush(batch:PushBatch|undefined,event:PushEvent,now=Date.now()):PushBatch{
 const b=batch||{first:now,events:[]};const existing=b.events.find(e=>e.key===event.key&&e.kind===event.kind&&e.post===event.post);
 if(existing){existing.count+=event.count;existing.name=event.name}else b.events.push({...event});
 return b;
}
export function batchDue(batch:PushBatch,interval:PushInterval,now=Date.now()){return now>=batch.first+interval*60000&&now>=(batch.retryAt||0)}
const quantity=(n:number,singular:string,plural:string)=>n+' '+(n===1?singular:plural);
export function batchMessage(events:PushEvent[]){
 const count=events.reduce((n,e)=>n+e.count,0),comments=events.filter(e=>e.kind==='comment').reduce((n,e)=>n+e.count,0),reactions=events.filter(e=>e.kind==='reaction').reduce((n,e)=>n+e.count,0),feeds=events.filter(e=>e.kind==='feed').reduce((n,e)=>n+e.count,0),watches=events.filter(e=>e.kind==='watch').reduce((n,e)=>n+e.count,0);
 if(events.length===1){const e=events[0];return {body:e.kind==='comment'?(count===1?'New comment on your publication':count+' new comments'):e.kind==='reaction'?(count===1?'New reaction to your publication':count+' new reactions'):e.name.slice(0,100)+' · '+quantity(count,e.kind==='watch'?'new result':'new update',e.kind==='watch'?'new results':'new updates'),path:comments||reactions?'/social/notifications':'/social'}}
 return {body:count+' new updates · '+[feeds?quantity(feeds,'feed update','feed updates'):'',watches?quantity(watches,'search result','search results'):'',comments?quantity(comments,'comment','comments'):'',reactions?quantity(reactions,'reaction','reactions'):''].filter(Boolean).join(', '),path:feeds||watches?'/social':'/social/notifications'};
}
