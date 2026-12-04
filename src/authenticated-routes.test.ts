import test from 'node:test';
import assert from 'node:assert/strict';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {Identity} from './auth.js';
import {handlePushRoutes} from './server/push-routes.js';
import {handleDeviceRoutes} from './server/device-routes.js';
const identity:Identity={id:'u_'+'a'.repeat(40),name:'Test',provider:'passkey'};
function fixture(method='GET'){
 let status=0;let payload:unknown;
 const req={method,headers:{}} as IncomingMessage;
 const res={writeHead:(code:number)=>{status=code},end:(value:unknown)=>{payload=value}} as unknown as ServerResponse;
 return {req,res,status:()=>status,payload:()=>payload};
}
const url=(path:string)=>new URL(path,'http://localhost');
test('push endpoints reject guest and sessionless requests without touching storage',async()=>{
 for(const [principal,guest] of [[identity,true],[identity,false],[null,false]] as const){
  const f=fixture();assert.equal(await handlePushRoutes(f.req,f.res,url('/api/social/push'),identity,principal,guest),true);assert.equal(f.status(),403);
 }
});
test('unknown push method returns 405 after device guard and unrelated route falls through',async()=>{
 const f=fixture('PATCH');assert.equal(await handlePushRoutes(f.req,f.res,url('/api/social/push'),identity,{...identity,sessionId:'test-session'},false),true);assert.equal(f.status(),405);
 const g=fixture();assert.equal(await handlePushRoutes(g.req,g.res,url('/api/state'),identity,null,false),false);assert.equal(g.status(),0);
});
test('restricted credentials cannot manage devices or passkeys',async()=>{
 for(const path of ['/api/devices/sessions','/api/passkeys','/api/passkeys/register/options']){
  const f=fixture();assert.equal(await handleDeviceRoutes(f.req,f.res,url(path),{...identity,profileScope:[identity.id]},false),true);assert.equal(f.status(),403);
 }
});
test('device routes preserve guest fallthrough and reject missing current session',async()=>{
 const f=fixture('DELETE');assert.equal(await handleDeviceRoutes(f.req,f.res,url('/api/devices/sessions'),identity,false),true);assert.equal(f.status(),403);
 const g=fixture();assert.equal(await handleDeviceRoutes(g.req,g.res,url('/api/passkeys'),identity,true),false);
 const h=fixture();assert.equal(await handleDeviceRoutes(h.req,h.res,url('/api/me'),identity,false),false);
});
