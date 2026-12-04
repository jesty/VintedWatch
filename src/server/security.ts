import {createHash,timingSafeEqual} from 'node:crypto';
import type {IncomingMessage} from 'node:http';
import {isIP} from 'node:net';

export function setupTokenValid(value:unknown,expected=process.env.SETUP_TOKEN||''):boolean{
 if(expected.length<32||typeof value!=='string'||value.length>512)return false;
 const hash=(s:string)=>createHash('sha256').update(s).digest();
 return timingSafeEqual(hash(value),hash(expected));
}
export class RateLimiter{
 private buckets=new Map<string,{count:number;until:number}>();
 constructor(private maxKeys=10000){}
 allow(key:string,max:number,windowMs:number,now=Date.now()){
  const old=this.buckets.get(key);
  if(old&&old.until>now){if(old.count>=max)return false;old.count++;return true}
  if(this.buckets.size>=this.maxKeys){for(const [k,v] of this.buckets)if(v.until<=now)this.buckets.delete(k);if(this.buckets.size>=this.maxKeys)return false}
  this.buckets.set(key,{count:1,until:now+windowMs});return true;
 }
}
const limits=new RateLimiter();
export function authRequestAllowed(req:IncomingMessage,path:string){
 // Only trust the rightmost forwarded address when the operator explicitly
 // configures a trusted single reverse proxy. Default is socket address.
 const forwarded=String(req.headers['x-forwarded-for']||'').split(',').at(-1)?.trim()||'';
 const ip=process.env.TRUST_SINGLE_PROXY==='1'&&isIP(forwarded)?forwarded:req.socket.remoteAddress||'unknown';
 const polling=path==='/api/devices/status';
 const group=polling?'poll':path==='/api/devices/start'?'pair-start':path.includes('/signup/')?'signup':'auth';
 const perIp=polling?120:group==='pair-start'?5:group==='signup'?8:30;
 const global=polling?1200:group==='pair-start'?30:group==='signup'?30:300;
 return limits.allow(group+':'+ip,perIp,60000)&&limits.allow(group+':global',global,60000);
}
