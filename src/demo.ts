import {randomBytes} from 'node:crypto';
import {database,getRecord,putRecord,recordIds,storageReady} from './sqlite-store.js';
export const DEMO=process.env.DEMO_MODE==='true';
const int=(key:string,fallback:number,min:number,max:number)=>{const n=Number(process.env[key]||fallback);if(!Number.isInteger(n)||n<min||n>max)throw Error('Invalid '+key);return n};
export const DEMO_TTL=int('DEMO_ACCOUNT_TTL_MINUTES',60,1,1440)*60000;
export const DEMO_MAX=int('DEMO_MAX_ACCOUNTS',50,1,500);
export function demoExpiry(id:string){return storageReady()?getRecord<{expires:number}>('demo-account',id)?.expires||0:0}
export function demoActive(id:string){return !DEMO||demoExpiry(id)>Date.now()}
export function demoCapacity(){return recordIds('demo-account').filter(id=>demoActive(id)).length<DEMO_MAX}
export function registerDemo(id='u_'+randomBytes(20).toString('hex')){if(!DEMO||!demoCapacity()||demoExpiry(id))throw Error('Demo account limit or invalid account');putRecord('demo-account',id,{expires:Date.now()+DEMO_TTL});return id}
export function expiredDemoIds(){return DEMO?recordIds('demo-account').filter(id=>!demoActive(id)):[]}
export function deleteDemoRecords(id:string){if(!DEMO||!demoExpiry(id)||demoActive(id))throw Error('Invalid demo cleanup');const db=database();db.prepare('DELETE FROM profiles WHERE id=?').run(id);db.prepare('DELETE FROM interaction_notifications WHERE owner=? OR actor LIKE ? OR post LIKE ?').run(id,'%'+id.slice(2)+'%','%'+id.slice(2)+'%');db.prepare('DELETE FROM reactions WHERE actor LIKE ? OR post LIKE ?').run('%'+id.slice(2)+'%','%'+id.slice(2)+'%');db.prepare("DELETE FROM records WHERE id=? AND kind IN ('watch-user','push-preferences')").run(id);for(const key of recordIds('push-device')){const v=getRecord<{owner:string;principal:string}>('push-device',key);if(v?.owner===id||v?.principal===id)db.prepare("DELETE FROM records WHERE id=? AND kind IN ('push-device','push-cursor')").run(key)}}
export function finishDemoCleanup(id:string){database().prepare("DELETE FROM records WHERE kind='demo-account' AND id=?").run(id)}
