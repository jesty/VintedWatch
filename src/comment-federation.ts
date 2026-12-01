import {storageReady,readLedger,writeLedger,transaction,commentPage} from './sqlite-store.js';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {createHash,generateKeyPairSync,randomBytes,randomUUID,sign,verify,createPublicKey} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {request} from 'node:https';
import {ROOT} from './multi-store.js';
export type Author={profile:string;name:string;avatar?:string};
export type Intent={issuer:string;audience:string;post:string;operation:'add'|'delete';author:Author;text:string;comment:string;issued:number;nonce:string};
export type Envelope={intent:Intent;signature:string};
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const origin=()=>new URL(process.env.PUBLIC_URL||'http://localhost:3000').origin;
const dir=()=>join(ROOT,'shared');
const path=()=>join(dir(),'comment-federation-key.json');
let cached:{privateKey:string;publicKey:string}|undefined;
export function instanceKeys(){
 if(cached)return cached;
 mkdirSync(dir(),{recursive:true,mode:0o700});
 try{cached=JSON.parse(readFileSync(path(),'utf8'));return cached!}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
 const kp=generateKeyPairSync('ed25519');
 const keys={privateKey:kp.privateKey.export({format:'pem',type:'pkcs8'}).toString(),publicKey:kp.publicKey.export({format:'pem',type:'spki'}).toString()};
 try{writeFileSync(path(),JSON.stringify(keys),{mode:0o600,flag:'wx'});cached=keys}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;cached=JSON.parse(readFileSync(path(),'utf8'))}
 return cached!;
}
export function blocked(issuer:string){return (process.env.SECONDWATCH_BLOCKED_INSTANCES||'').split(',').some(s=>s.trim().toLowerCase()===issuer.toLowerCase()||s.trim().toLowerCase()===new URL(issuer).hostname.toLowerCase())}
export function canonicalPost(value:string){const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||!/^\/social\/u\/[a-f0-9]{40}\/post\/[a-f0-9-]{36}$/.test(u.pathname))throw Error('Invalid publication URL');return u.href}
export function commentEndpoint(post:string){return canonicalPost(post)+'/comments'}
export function authorValid(a:Author,issuer:string){if(!a||typeof a.profile!=='string'||typeof a.name!=='string'||!a.name.trim()||a.name.length>100)return false;try{const u=new URL(a.profile);return u.origin===issuer&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/social\/u\/[a-f0-9]{40}\/$/.test(u.pathname)}catch{return false}}
export function intentValid(i:Intent,post:string,now=Date.now()){try{return !!i&&i.audience===new URL(post).origin&&i.post===post&&canonicalPost(i.post)===post&&new URL(i.issuer).origin===i.issuer&&authorValid(i.author,i.issuer)&&Number.isSafeInteger(i.issued)&&Math.abs(now-i.issued)<=120000&&/^[a-f0-9-]{36}$/.test(i.nonce)&&(i.operation==='add'?typeof i.text==='string'&&i.text.trim().length>0&&i.text.length<=2000&&i.comment==='':i.operation==='delete'&&i.text===''&&/^[a-f0-9-]{36}$/.test(i.comment))}catch{return false}}
export function signedIntent(intent:Intent,key=instanceKeys().privateKey):Envelope{return {intent,signature:sign(null,Buffer.from(JSON.stringify(intent)),key).toString('base64url')}}
export function checkSignature(env:Envelope,key:string){try{return typeof env.signature==='string'&&env.signature.length<=128&&createPublicKey(key).asymmetricKeyType==='ed25519'&&verify(null,Buffer.from(JSON.stringify(env.intent)),key,Buffer.from(env.signature,'base64url'))}catch{return false}}
function publicV4(ip:string){if(isIP(ip)!==4)return false;const [a,b]=ip.split('.').map(Number);return !(a===0||a===10||a===127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19)||a>=224)}
export async function remoteJson(url:string,body?:unknown):Promise<any>{
 const u=new URL(url);if(u.protocol!=='https:'||u.port&&u.port!=='443'||u.username||u.password||u.hash||u.hostname==='localhost'||u.hostname.endsWith('.local'))throw Error('Federation requires public HTTPS');
 if(blocked(u.origin))throw Error('Instance blocked');
 const addrs=await lookup(u.hostname,{family:4,all:true});if(!addrs.length||addrs.some(a=>!publicV4(a.address)))throw Error('Private federation address');
 const payload=body===undefined?undefined:JSON.stringify(body);
 return new Promise((resolve,reject)=>{const req=request(u,{method:payload===undefined?'GET':'POST',family:4,lookup:(_host,_options,cb)=>cb(null,addrs[0].address,4),headers:{Accept:'application/json',...(payload?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}:{})}},res=>{let size=0;const chunks:Buffer[]=[];res.on('data',chunk=>{size+=chunk.length;if(size>512000){req.destroy(Error('Federation response too large'));return}chunks.push(Buffer.from(chunk))});res.on('end',()=>{try{if(res.statusCode!==200&&res.statusCode!==201)throw Error('Remote comments unavailable');resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))}catch(e){reject(e)}});res.on('error',reject)});const timer=setTimeout(()=>req.destroy(Error('Federation timeout')),10000);req.on('close',()=>clearTimeout(timer));req.on('error',reject);req.end(payload)});
}
export async function authenticateEnvelope(env:Envelope,post:string){if(!env||!intentValid(env.intent,post)||blocked(env.intent.issuer))throw Error('Invalid signed comment');const issuer=env.intent.issuer;const key=issuer===origin()?instanceKeys().publicKey:await remoteJson(issuer+'/.well-known/secondwatch.json').then(d=>{if(d?.origin!==issuer||d?.version!==1||typeof d.publicKey!=='string'||d.publicKey.length>512)throw Error('Invalid instance identity');return d.publicKey});if(!checkSignature(env,key))throw Error('Invalid comment signature');return env.intent}
export function makeIntent(post:string,author:Author,operation:'add'|'delete',text='',comment=''):Intent{return {issuer:origin(),audience:new URL(post).origin,post,author,operation,text,comment,issued:Date.now(),nonce:randomUUID()}}
export type StoredComment={id:string;text:string;createdAt:string;author:Author|null;tokenHash?:string};
type Ledger={comments:StoredComment[];nonces:Record<string,number>};
export function canDelete(c:StoredComment,actor:string|undefined,owner:string,token?:string){return !!(actor&&(actor===owner||actor===c.author?.profile)||token&&c.tokenHash===digest(token))}
const ledgerPath=(post:string)=>join(dir(),'comments',digest(post)+'.json');
async function load(post:string):Promise<Ledger>{if(storageReady())return readLedger<Ledger>(digest(post));try{return JSON.parse(await readFile(ledgerPath(post),'utf8'))}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {comments:[],nonces:{}};throw e}}
async function save(post:string,data:Ledger){if(storageReady()){transaction(()=>writeLedger(digest(post),data));return}await mkdir(join(dir(),'comments'),{recursive:true,mode:0o700});const p=ledgerPath(post),tmp=p+'.'+randomUUID()+'.tmp';await writeFile(tmp,JSON.stringify(data),{mode:0o600});await rename(tmp,p)}
export async function listComments(post:string){return (await load(post)).comments.map(({tokenHash,...c})=>c)}
const limits=new Map<string,{count:number;until:number}>();
export function rateLimit(key:string,max=12){const now=Date.now();for(const [k,v] of limits)if(v.until<=now)limits.delete(k);const v=limits.get(key)||{count:0,until:now+60000};if(v.count>=max||limits.size>=10000&&!limits.has(key))throw Error('Too many comment requests');v.count++;limits.set(key,v)}
async function changeCommentsInternal(post:string,owner:string,operation:'add'|'delete',text:string,comment:string,author:Author|null,token?:string,intent?:Intent){
 const data=await load(post);const now=Date.now();
 for(const [k,v] of Object.entries(data.nonces))if(v<now-240000)delete data.nonces[k];
 if(intent){const k=digest(intent.issuer+':'+intent.nonce);if(data.nonces[k])throw Error('Repeated comment request');data.nonces[k]=now}
 if(operation==='add'){if(typeof text!=='string'||!text.trim()||text.length>2000)throw Error('Invalid comment');if(data.comments.length>=500)throw Error('Comment limit reached');const secret=author?undefined:randomBytes(32).toString('base64url');const c:StoredComment={id:randomUUID(),text:text.trim(),createdAt:new Date().toISOString(),author,...(secret?{tokenHash:digest(secret)}:{})};data.comments.push(c);await save(post,data);return {comments:data.comments.map(({tokenHash,...c})=>c),id:c.id,token:secret}}
 const c=data.comments.find(c=>c.id===comment);if(!c||!canDelete(c,author?.profile,owner,token))throw Error('Comment deletion not authorized');data.comments=data.comments.filter(c=>c.id!==comment);await save(post,data);return {comments:data.comments.map(({tokenHash,...c})=>c)}
}

const commentQueues=new Map<string,Promise<unknown>>();
export async function changeComments(...args:Parameters<typeof changeCommentsInternal>){
 const post=args[0],prior=commentQueues.get(post)||Promise.resolve();
 const work=prior.catch(()=>{}).then(()=>changeCommentsInternal(...args));commentQueues.set(post,work);
 try{return await work}finally{if(commentQueues.get(post)===work)commentQueues.delete(post)}
}
