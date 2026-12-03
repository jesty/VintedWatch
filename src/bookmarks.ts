import {DEMO,DEMO_MAX_BOOKMARKS,requireDemoActive} from './demo.js';
import {createHash} from 'node:crypto';
import {database,transaction} from './sqlite-store.js';
export type Bookmark={id:string;kind:'post'|'search';title:string;url:string;sourceUrl:string;sourceName:string;savedAt:string;ageRating?:number;externalUrl?:string;image?:string|null;description?:string;itemId?:string;feedSlug?:string};
export type BookmarkInput=Omit<Bookmark,'id'|'savedAt'>;
function table(){const d=database();d.exec('CREATE TABLE IF NOT EXISTS bookmarks(owner TEXT NOT NULL,id TEXT NOT NULL,savedAt TEXT NOT NULL,data TEXT NOT NULL CHECK(json_valid(data)),PRIMARY KEY(owner,id)); CREATE INDEX IF NOT EXISTS bookmarks_order ON bookmarks(owner,savedAt DESC,id)');return d}
export function bookmarkId(kind:Bookmark['kind'],url:string){return createHash('sha256').update(kind+'\\n'+url).digest('hex')}
export function listBookmarks(owner:string):Bookmark[]{return table().prepare('SELECT data FROM bookmarks WHERE owner=? ORDER BY savedAt DESC,id').all(owner).map(r=>JSON.parse(String(r.data)) as Bookmark)}
export function saveBookmark(owner:string,input:BookmarkInput):Bookmark{
 requireDemoActive(owner);const d=table(),id=bookmarkId(input.kind,input.url);let result!:Bookmark;
 transaction(()=>{const existing=d.prepare('SELECT data FROM bookmarks WHERE owner=? AND id=?').get(owner,id);if(existing){result=JSON.parse(String(existing.data));return}if(Number(d.prepare('SELECT count(*) AS n FROM bookmarks WHERE owner=?').get(owner)?.n)>=(DEMO?DEMO_MAX_BOOKMARKS:500))throw Error('Bookmark limit reached');result={...input,id,savedAt:new Date().toISOString()};if(Buffer.byteLength(JSON.stringify(result))>16000)throw Error('Bookmark exceeds size limit');d.prepare('INSERT INTO bookmarks VALUES(?,?,?,?)').run(owner,id,result.savedAt,JSON.stringify(result))});return result;
}
export function deleteBookmark(owner:string,id:string){if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid bookmark');table().prepare('DELETE FROM bookmarks WHERE owner=? AND id=?').run(owner,id)}
