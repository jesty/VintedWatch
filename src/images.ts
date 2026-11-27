import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile, rename, rm, readdir, stat, unlink} from 'node:fs/promises';
import sharp from 'sharp';
import {join} from 'node:path';
import type {APIRequestContext} from 'playwright';
import {ROOT} from './multi-store.js';
export const IMAGE_DIR = join(ROOT, 'shared', 'images');
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
// Feed cards are typically ~150–220 CSS pixels: a 360px thumbnail balances clarity and storage.
export const THUMBNAIL_WIDTH = 360;
export const THUMBNAIL_HEIGHT = 480;
const THUMBNAIL_QUALITY = 68;
// Binary gigabytes: the 4 GiB threshold is below the available 4.5 GB volume.
export const IMAGE_CACHE_LIMIT_BYTES = 4 * 1024 ** 3;
export const IMAGE_CACHE_CLEANUP_BYTES = 100 * 1024 ** 2;
const IMAGE_FILE_NAME = /^[a-f0-9]{64}$/;
let cleanupQueue: Promise<void> = Promise.resolve();
let cacheWriters = 0;
export function imageKey(url: string): string {return createHash('sha256').update(url).digest('hex');}
function allowed(url: string): boolean {
 try {const u=new URL(url); return u.protocol==='https:' && (u.hostname==='vinted.net' || u.hostname.endsWith('.vinted.net') || u.hostname==='vinted.com' || u.hostname.endsWith('.vinted.com'));} catch {return false;}
}
function imageBuffer(body:Buffer, mime:string) {
 return body.length>0 && body.length<=MAX_IMAGE_BYTES && /^image\/(jpeg|png|webp|avif|gif)(?:;|$)/i.test(mime) && (body[0]===0xff || body[0]===0x89 || body.toString('ascii',0,4)==='RIFF' || body.toString('ascii',4,12).startsWith('ftypavif') || body.toString('ascii',0,3)==='GIF');
}
/** Convert untrusted downloaded images into small static thumbnails before saving to disk. */
export async function makeThumbnail(input: Buffer): Promise<Buffer> {
 return sharp(input,{limitInputPixels:40_000_000,animated:false})
  .rotate()
  .resize(THUMBNAIL_WIDTH,THUMBNAIL_HEIGHT,{fit:'inside',withoutEnlargement:true})
  .webp({quality:THUMBNAIL_QUALITY,effort:4})
  .toBuffer();
}
/**
 * FIFO photo cache: evict oldest stored thumbnails first, never listing/user JSON.
 * mtime is the insertion time because cached images are never rewritten on reads.
 * A single cleanup queue prevents overlapping evictions within this process.
 */
export function enforceImageCacheLimit():Promise<void>{
 const run=cleanupQueue.catch(()=>{}).then(async()=>{
  // Save operations are short and finish before a follow-up check. Do not sweep
  // a half-written batch of thumbnails or race with atomic file renames.
  if(cacheWriters>0)return;
  let names:string[];
  try{names=await readdir(IMAGE_DIR)}catch(err){if((err as NodeJS.ErrnoException).code==='ENOENT')return;throw err}
  const files:{name:string;size:number;mtimeMs:number}[]=[];
  let total=0;
  for(const name of names){
   if(!IMAGE_FILE_NAME.test(name))continue;
   try{
    const info=await stat(join(IMAGE_DIR,name));
    if(!info.isFile())continue;
    total+=info.size;
    files.push({name,size:info.size,mtimeMs:info.mtimeMs});
   }catch(err){if((err as NodeJS.ErrnoException).code!=='ENOENT')throw err}
  }
  if(total<IMAGE_CACHE_LIMIT_BYTES)return;
  // Files with equal timestamps use their name as a deterministic tie breaker.
  files.sort((a,b)=>a.mtimeMs-b.mtimeMs||a.name.localeCompare(b.name));
  let removed=0;
  for(const file of files){
   if(removed>=IMAGE_CACHE_CLEANUP_BYTES)break;
   try{await unlink(join(IMAGE_DIR,file.name));removed+=file.size}
   catch(err){if((err as NodeJS.ErrnoException).code!=='ENOENT')throw err}
  }
  console.info(`Image cache FIFO cleanup: removed ${(removed/1024**2).toFixed(1)} MiB; ${((total-removed)/1024**3).toFixed(2)} GiB remaining`);
 });
 cleanupQueue=run;
 return run;
}
async function saveThumbnail(path:string,input:Buffer): Promise<boolean>{
 let thumbnail:Buffer;
 try{thumbnail=await makeThumbnail(input)}catch(e){console.warn('Skipping unreadable listing image:',e);return false}
 // Never evict a file while a thumbnail is being committed to the directory.
 await cleanupQueue.catch(()=>{});
 cacheWriters++;
 try{
  await mkdir(IMAGE_DIR,{recursive:true,mode:0o700});
  const tmp=`${path}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  try{
   await writeFile(tmp,thumbnail,{mode:0o600,flag:'wx'});
   await rename(tmp,path);
  }finally{await rm(tmp,{force:true}).catch(()=>{})}
 }finally{cacheWriters--}
 // If another concurrent writer was active, its own completion checks the limit.
 await enforceImageCacheLimit().catch(e=>console.warn('Image cache cleanup failed:',e));
 return true;
}
export async function cacheImage(url?: string, request?:APIRequestContext): Promise<string | undefined> {
 if (!url || !allowed(url)) return undefined;
 const key=imageKey(url), path=join(IMAGE_DIR,key);
 try {await readFile(path); return `/api/images/${key}`;} catch {}
 let body: Buffer|undefined;
 try {
  if (request) {
   const response=await request.get(url,{timeout:12000,headers:{Referer:'https://www.vinted.it/',Accept:'image/avif,image/webp,image/*;q=0.8'}});
   if(response.ok() && Number(response.headers()['content-length']||0)<=MAX_IMAGE_BYTES){const data=await response.body();if(imageBuffer(data,response.headers()['content-type']||''))body=data;}
  }
 } catch {}
 if (!body) try {
  const response=await fetch(url,{signal:AbortSignal.timeout(12000),headers:{'User-Agent':'Mozilla/5.0','Referer':'https://www.vinted.it/','Accept':'image/avif,image/webp,image/*;q=0.8'}});
  if(response.ok() && Number(response.headers.get('content-length')||0)<=MAX_IMAGE_BYTES){const data=Buffer.from(await response.arrayBuffer());if(imageBuffer(data,response.headers.get('content-type')||''))body=data;}
 } catch {}
 if(!body)return undefined;
 if(!await saveThumbnail(path,body))return undefined;
 return `/api/images/${key}`;
}
export async function readCachedImage(key:string):Promise<Buffer|null> {
 if(!/^[a-f0-9]{64}$/.test(key)) return null;
 try{return await readFile(join(IMAGE_DIR,key));}catch{return null;}
}
export function cachedImageMime(data:Buffer):string {
 if(data[0]===0x89)return 'image/png';
 if(data.toString('ascii',0,4)==='RIFF')return 'image/webp';
 if(data.toString('ascii',4,12).startsWith('ftypavif'))return 'image/avif';
 if(data.toString('ascii',0,3)==='GIF')return 'image/gif';
 return 'image/jpeg';
}

/** PNG fallback captured from the rendered listing image inside Chromium. */
export async function cacheScreenshotImage(id: string, buffer: Buffer): Promise<string | undefined> {
 if (!/^\d{1,24}$/.test(id) || !imageBuffer(buffer, 'image/png')) return undefined;
 const key = createHash('sha256').update('screenshot:'+id).digest('hex');
 if(!await saveThumbnail(join(IMAGE_DIR,key),buffer))return undefined;
 return `/api/images/${key}`;
}
