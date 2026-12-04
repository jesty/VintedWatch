import {isIP} from 'node:net';
export function normalizeListenHost(value:string):string {
 const host=value.trim();
 if(host.startsWith('[')&&host.endsWith(']')&&isIP(host.slice(1,-1))===6)return host.slice(1,-1);
 return host;
}
export function listenOrigin(host:string,port:number):string {
 return 'http://'+(isIP(host)===6?'['+host+']':host)+':'+port;
}
