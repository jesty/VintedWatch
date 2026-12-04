import type {IncomingMessage,ServerResponse} from 'node:http';
export function send(res:ServerResponse,status:number,value:unknown){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value))}
export async function body(req:IncomingMessage){
 const parts:Buffer[]=[];let n=0;
 for await(const chunk of req){n+=chunk.length;if(n>64_000)throw Error('Social request exceeds size limit');parts.push(Buffer.from(chunk))}
 return JSON.parse(Buffer.concat(parts).toString('utf8')||'{}');
}
