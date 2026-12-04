import test from 'node:test';
import assert from 'node:assert/strict';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {publicComments,handleFederationKeys} from './modules/federation/routes.js';
function fixture(method:string){
 let status=0;const headers:Record<string,string>={};
 const req={method,headers:{}} as IncomingMessage;
 const res={setHeader:(key:string,value:string)=>{headers[key]=value},writeHead:(code:number)=>{status=code},end:()=>{}} as unknown as ServerResponse;
 return {req,res,headers,status:()=>status};
}
test('federated comment preflight keeps CORS and does not access storage',async()=>{
 const f=fixture('OPTIONS');
 const url=new URL('https://instance.example/social/u/'+'a'.repeat(40)+'/post/12345678-1234-1234-1234-123456789abc/comments');
 assert.equal(await publicComments(f.req,f.res,url),true);assert.equal(f.status(),204);assert.equal(f.headers['Access-Control-Allow-Origin'],'*');
});
test('federation key rotation rejects non-administrators',async()=>{
 const f=fixture('POST');assert.equal(await handleFederationKeys(f.req,f.res,'federation/rotate-all','POST',{id:'u_'+'a'.repeat(40),name:'Test',provider:'passkey'},false),true);assert.equal(f.status(),403);
});
test('federation handlers leave unrelated paths untouched',async()=>{
 const f=fixture('GET');assert.equal(await publicComments(f.req,f.res,new URL('https://instance.example/other')),false);assert.equal(f.status(),0);
});
