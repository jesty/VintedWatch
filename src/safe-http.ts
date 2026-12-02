import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {request as httpRequest} from 'node:http';
import {request as httpsRequest} from 'node:https';

// IPv4-only outbound transport deliberately fails closed on IPv6-only hosts.
// Do not use a second DNS lookup after validation.
export function publicIPv4(ip:string):boolean{
 if(isIP(ip)!==4)return false;
 const [a,b,c]=ip.split('.').map(Number);
 return !(a===0||a===10||a===127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===88&&c===99)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113||a>=224);
}
export function publicURL(value:string):URL{
 const u=new URL(value);
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port&&u.port!==(u.protocol==='https:'?'443':'80')||u.hostname==='localhost'||u.hostname.endsWith('.localhost')||u.hostname.endsWith('.local'))throw Error('Use a public HTTP(S) URL');
 if(u.hostname.includes(':')||isIP(u.hostname)&&!publicIPv4(u.hostname))throw Error('Private network address');
 return u;
}
export async function resolvePublic(value:string){
 const url=publicURL(value);
 const addresses=await lookup(url.hostname,{family:4,all:true});
 if(!addresses.length||addresses.some(a=>!publicIPv4(a.address)))throw Error('Private network address');
 return {url,address:addresses[0].address};
}
export async function assertPublicUrl(value:string){await resolvePublic(value)}
type Options={prefixOnly?:boolean;maxBytes?:number;timeoutMs?:number;headers?:Record<string,string>;body?:string;redirects?:number;allow?:(url:URL)=>boolean};
export async function safeHttp(value:string,options:Options={}):Promise<{body:Buffer;contentType:string;url:string}>{
 const max=options.maxBytes??1500000,deadline=Date.now()+(options.timeoutMs??12000);
 let current=value;
 for(let hop=0;hop<=(options.redirects??3);hop++){
  const remaining=deadline-Date.now();if(remaining<=0)throw Error('Remote request timeout');
  const target=publicURL(current);if(options.allow&&!options.allow(target))throw Error('Remote host not allowed');
  let timer:ReturnType<typeof setTimeout>|undefined;
  const {url,address}=await Promise.race([resolvePublic(current),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('DNS timeout')),remaining)})]).finally(()=>clearTimeout(timer));
  const result=await new Promise<{body:Buffer;contentType:string;location?:string}>((resolve,reject)=>{
   const transport=url.protocol==='https:'?httpsRequest:httpRequest;
   const req=transport(url,{method:options.body===undefined?'GET':'POST',agent:false,family:4,...{autoSelectFamily:false},lookup:(_host,_opts,cb)=>cb(null,address,4),headers:{'Accept-Encoding':'identity',...options.headers,...(options.body===undefined?{}:{'Content-Length':String(Buffer.byteLength(options.body))})}},res=>{
    const status=res.statusCode||0;
    if([301,302,303,307,308].includes(status)){const location=res.headers.location;res.destroy();if(!location||options.body!==undefined){reject(Error('Remote redirect not allowed'));return}resolve({body:Buffer.alloc(0),contentType:'',location});return}
    if(status<200||status>=300){res.destroy();reject(Error('Remote HTTP '+status));return}
    if(res.headers['content-encoding']&&res.headers['content-encoding']!=='identity'||(!options.prefixOnly&&Number(res.headers['content-length']||0)>max)){res.destroy();reject(Error('Remote response exceeds limits'));return}
    let size=0;const chunks:Buffer[]=[];
    res.on('data',chunk=>{if(options.prefixOnly&&size+chunk.length>=max){chunks.push(Buffer.from(chunk).subarray(0,max-size));resolve({body:Buffer.concat(chunks),contentType:String(res.headers['content-type']||'')});res.destroy();return}size+=chunk.length;if(size>max){req.destroy(Error('Remote response exceeds size limit'));return}chunks.push(Buffer.from(chunk))});
    res.once('end',()=>resolve({body:Buffer.concat(chunks),contentType:String(res.headers['content-type']||'')}));
    res.once('error',reject);res.once('aborted',()=>reject(Error('Remote response interrupted')));
   });
   const timeout=setTimeout(()=>req.destroy(Error('Remote request timeout')),Math.max(1,deadline-Date.now()));
   req.once('close',()=>clearTimeout(timeout));req.once('error',reject);req.end(options.body);
  });
  if(result.location){current=new URL(result.location,url).href;continue}
  return {...result,url:url.href};
 }
 throw Error('Too many remote redirects');
}
