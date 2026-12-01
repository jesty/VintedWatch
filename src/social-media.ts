import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {imageGate,uploadGate} from './performance.js';
/** Public, immutable user-owned Social media, separate from evictable Actions image cache. */
import {createHash,randomUUID} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {mkdir,readFile,readdir,stat,rename,writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import sharp from 'sharp';
import {ROOT} from './multi-store.js';
const DIR=join(ROOT,'social','media');
const MAX_UPLOAD=15_000_000;
const MAX_ACCOUNT=200_000_000;
const validId=(id:string)=>/^u_[a-f0-9]{40}$/.test(id);
const directory=(id:string)=>{if(!validId(id))throw Error('Invalid account');return join(DIR,id.slice(2))};
const types:Record<string,string>={webp:'image/webp',mp4:'video/mp4',webm:'video/webm',pdf:'application/pdf',txt:'text/plain',zip:'application/zip',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
const fileExtensions:Record<string,string>={pdf:'pdf',txt:'txt',zip:'zip',docx:'docx',xlsx:'xlsx'};
const fileFromUrl=(url:string)=>/^\/social\/media\/([a-f0-9]{40})\/([a-f0-9]{64})\.(webp|mp4|webm|pdf|txt|zip|docx|xlsx)$/.exec(url);
const videoType=(b:Buffer):'mp4'|'webm'|null=>{
 if(b.length>12&&b.toString('ascii',4,8)==='ftyp')return 'mp4';
 if(b.length>4&&b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3)return 'webm';
 return null;
};
function result(res:ServerResponse,status:number,object:unknown){
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 res.end(JSON.stringify(object));
}
export async function uploadMedia(req:IncomingMessage,res:ServerResponse,id:string){
 try{await uploadGate.run(()=>uploadMediaInternal(req,res,id))}catch{req.resume();result(res,503,{error:'Server busy; please retry'})}
}
async function uploadMediaInternal(req:IncomingMessage,res:ServerResponse,id:string){
 try{
  const header=req.headers['content-type']||'';
  if(!['image/jpeg','image/png','image/webp','image/gif',...Object.values(types)].includes(header))throw Error('Unsupported media type');
  if(Number(req.headers['content-length']||0)>MAX_UPLOAD)throw Error('Media file exceeds 15 MB');
  const chunks:Buffer[]=[];let total=0;
  for await(const part of req){const b=Buffer.from(part);total+=b.length;if(total>MAX_UPLOAD)throw Error('Media file exceeds 15 MB');chunks.push(b)}
  if(!total)throw Error('Empty media file');
  const raw=Buffer.concat(chunks);
  let extension:string,bytes:Buffer;
  if(header.startsWith('image/')){
   // Full-resolution camera images commonly exceed 30 MP. libvips can shrink JPEGs
   // while decoding; keep a bounded 150 MP safety limit for direct API uploads.
   try{
    bytes=await imageGate.run(()=>sharp(raw,{limitInputPixels:40_000_000,animated:false,sequentialRead:true})
     .rotate().resize(1280,1280,{fit:'inside',withoutEnlargement:true})
     .webp({quality:76,effort:4}).toBuffer());
   }catch(error){
    const detail=error instanceof Error?error.message:'';
    if(/pixel limit|image too large/i.test(detail))throw Error('Photo resolution exceeds the supported limit. Try a smaller image.');
    throw Error('The photo could not be processed. Please choose another one.');
   }
   extension='webp';
  }else if(header.startsWith('video/')){
   const kind=videoType(raw);
   if(!kind||header!==types[kind])throw Error('Invalid video data');
   extension=kind;bytes=raw;
  }else{
   const kind=Object.keys(fileExtensions).find(k=>types[k]===header);
   if(!kind)throw Error('Unsupported file format');
   if(kind==='pdf'&&!raw.subarray(0,5).equals(Buffer.from('%PDF-')))throw Error('Invalid PDF file');
   if(kind==='zip'||kind==='docx'||kind==='xlsx'){
    if(raw.length<4||raw[0]!==0x50||raw[1]!==0x4b)throw Error('Invalid ZIP or document file');
   }
   extension=kind;bytes=raw;
  }
  const folder=directory(id);
  await mkdir(folder,{recursive:true,mode:0o700});
  const entries=await readdir(folder,{withFileTypes:true});
  const stats=await Promise.all(entries.filter(e=>e.isFile()).map(e=>stat(join(folder,e.name))));
  const occupied=stats.reduce((n,st)=>n+st.size,0);
  if(occupied+bytes.length>MAX_ACCOUNT)throw Error('Media storage limit reached (200 MB)');
  const key=createHash('sha256').update(bytes).digest('hex');
  const target=join(folder,key+'.'+extension);
  try{await stat(target)}catch{
   const tmp=target+'.'+randomUUID()+'.tmp';
   await writeFile(tmp,bytes,{mode:0o600,flag:'wx'});
   await rename(tmp,target);
  }
  const origin=(process.env.PUBLIC_URL||'http://localhost:3000').replace(/\/$/,'');
  result(res,201,{url:origin+'/social/media/'+id.slice(2)+'/'+key+'.'+extension,kind:extension==='webp'?'image':['mp4','webm'].includes(extension)?'video':'file',size:bytes.length});
 }catch(error){const message=error instanceof Error?error.message:'Media upload failed';result(res,/unsupported|invalid|limit|empty|exceeds|could not be processed/i.test(message)?400:500,{error:message})}
}
export async function serveMedia(req:IncomingMessage,res:ServerResponse,path:string):Promise<boolean>{
 const match=fileFromUrl(path);if(!match)return false;
 const file=join(DIR,match[1],match[2]+'.'+match[3]);
 let size:number;
 try{const info=await stat(file);if(!info.isFile())throw Error('Not a file');size=info.size}catch{res.writeHead(404,{'Cache-Control':'no-store'});res.end();return true}
 const mime=types[match[3]];const etag='"'+match[2]+'"';
 const common={'Content-Type':mime,...(!['webp','mp4','webm'].includes(match[3])?{'Content-Disposition':'attachment; filename="secondwatch-attachment.'+match[3]+'"'}:{}),'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','ETag':etag,'Accept-Ranges':'bytes'};
 if(req.headers['if-none-match']===etag){res.writeHead(304,common);res.end();return true}
 const range=req.headers.range;
 if(range){
  const found=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(found){
   let start=found[1]?Number(found[1]):0;
   let end=found[2]?Number(found[2]):size-1;
   if(!found[1]&&found[2]){start=Math.max(0,size-Number(found[2]));end=size-1}
   if(start<=end&&start<size&&end<size){
    res.writeHead(206,{...common,'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1});await pipeline(createReadStream(file,{start,end}),res).catch(()=>res.destroy());return true;
   }
  }
  res.writeHead(416,{...common,'Content-Range':'bytes */'+size});res.end();return true;
 }
 res.writeHead(200,{...common,'Content-Length':size});await pipeline(createReadStream(file),res).catch(()=>res.destroy());return true;
}
