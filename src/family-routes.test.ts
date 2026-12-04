import test from 'node:test';
import assert from 'node:assert/strict';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {Identity} from './auth.js';
import {handleFamilyRoutes} from './server/family-routes.js';
type Context=Parameters<typeof handleFamilyRoutes>[3];
const principal:Identity={id:'u_'+'a'.repeat(40),name:'Test',provider:'passkey'};
async function call(path:string,method='GET',overrides:Partial<Context>={}){
 let status=0;let payload:unknown;
 const context:Context={principal:null,identity:null,instanceAdmin:false,GUEST:false,DEMO:false,users:new Map(),saveUserOrdered:async()=>{throw Error('Unexpected write')},...overrides};
 const req={method,headers:{}} as IncomingMessage;
 const res={writeHead:(code:number)=>{status=code},end:(value:unknown)=>{payload=value}} as unknown as ServerResponse;
 const handled=await handleFamilyRoutes(req,res,new URL(path,'http://localhost'),context);
 return {handled,status,payload};
}
test('family and blacklist routes require authentication',async()=>{
 for(const path of ['/api/family','/api/blacklist','/api/family/controls']){
  const r=await call(path);assert.equal(r.handled,true);assert.equal(r.status,401);
 }
});
test('parental controls require an unrestricted administrator',async()=>{
 const r=await call('/api/family/controls','GET',{principal,identity:principal});assert.equal(r.status,403);
 const restricted={...principal,profileScope:[principal.id]};
 const s=await call('/api/family/controls','GET',{principal:restricted,identity:restricted,instanceAdmin:true});assert.equal(s.status,403);
});
test('blacklist rejects unsupported methods before storage access',async()=>{
 const r=await call('/api/blacklist','PATCH',{principal,identity:principal});assert.equal(r.status,405);
});
test('family routes preserve guest and unrelated route fallthrough',async()=>{
 assert.equal((await call('/api/family','GET',{GUEST:true})).handled,false);
 assert.equal((await call('/api/me')).handled,false);
});
