import {requireDemoActive} from './demo.js';
import {randomUUID} from 'node:crypto';
import {database,transaction} from './sqlite-store.js';
import {rankFeed,type FeedAlgorithm} from './feed-algorithm.js';
type RankedEntry<I>={feed:{slug:string};item:I};
type Entry={id:string;publishedAt:string};
const TTL=10*60_000;
const MAX_SNAPSHOTS=16;
const MAX_PER_OWNER=4;
function tables(){
 const d=database();
 d.exec(`CREATE TEMP TABLE IF NOT EXISTS timeline_snapshots(token TEXT PRIMARY KEY,owner TEXT NOT NULL,scope TEXT NOT NULL,expires INTEGER NOT NULL,total INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS temp.timeline_expiry ON timeline_snapshots(expires);
 CREATE INDEX IF NOT EXISTS temp.timeline_owner ON timeline_snapshots(owner,expires);
 CREATE TEMP TABLE IF NOT EXISTS timeline_rows(token TEXT NOT NULL,position INTEGER NOT NULL,slug TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(token,position));`);
 return d;
}
function remove(token:string){const d=database();d.prepare('DELETE FROM timeline_rows WHERE token=?').run(token);d.prepare('DELETE FROM timeline_snapshots WHERE token=?').run(token)}
function prune(owner:string){
 const d=database();
 const expired=d.prepare('SELECT token FROM timeline_snapshots WHERE expires<=?').all(Date.now());
 const excess=d.prepare('SELECT token FROM timeline_snapshots WHERE owner=? ORDER BY expires DESC,token LIMIT -1 OFFSET ?').all(owner,MAX_PER_OWNER-1);
 const global=d.prepare('SELECT token FROM timeline_snapshots ORDER BY expires DESC,token LIMIT -1 OFFSET ?').all(MAX_SNAPSHOTS-1);
 for(const r of [...expired,...excess,...global])remove(String(r.token));
}
export function createTimeline<I extends Entry>(owner:string,scope:string,entries:RankedEntry<I>[],algorithm:FeedAlgorithm,read:Iterable<string>){
 requireDemoActive(owner);const d=tables(),ranked=rankFeed(entries.slice(0,10000),algorithm,read),token=randomUUID();
 let bytes=0;const rows:Array<{slug:string;data:string}>=[];for(const {feed,item} of ranked){const data=JSON.stringify(item);bytes+=Buffer.byteLength(data);if(bytes>4_000_000)break;rows.push({slug:feed.slug,data})}
 transaction(()=>{prune(owner);d.prepare('INSERT INTO timeline_snapshots VALUES(?,?,?,?,?)').run(token,owner,scope,Date.now()+TTL,rows.length);const put=d.prepare('INSERT INTO timeline_rows VALUES(?,?,?,?)');rows.forEach(({slug,data},i)=>put.run(token,i,slug,data))});
 return token;
}
export function timelinePage<I>(owner:string,scope:string,token:string,offset:number,limit=40){
 const d=tables(),snapshot=d.prepare('SELECT total,expires FROM timeline_snapshots WHERE token=? AND owner=? AND scope=?').get(token,owner,scope);
 if(!snapshot||Number(snapshot.expires)<=Date.now())return null;
 d.prepare('UPDATE timeline_snapshots SET expires=? WHERE token=?').run(Date.now()+TTL,token);
 const total=Number(snapshot.total);
 const items=d.prepare('SELECT slug,data FROM timeline_rows WHERE token=? AND position>=? ORDER BY position LIMIT ?').all(token,offset,limit).map(r=>({feedSlug:String(r.slug),item:JSON.parse(String(r.data)) as I}));
 return {items,total,cursor:offset+items.length<total?token+':'+(offset+items.length):null,token};
}
export function parseCursor(value:string){const m=/^([a-f0-9-]{36}):(\d{1,7})$/.exec(value);return m?{token:m[1],offset:Number(m[2])}:null}

export function purgeDemoTimeline(owner:string){const d=tables();for(const row of d.prepare('SELECT token FROM timeline_snapshots WHERE owner=?').all(owner))remove(String(row.token))}
