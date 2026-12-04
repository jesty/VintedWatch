import test from 'node:test';
import assert from 'node:assert/strict';
import type {IncomingMessage,ServerResponse} from 'node:http';
import type {Identity} from './auth.js';
import type {SocialMutate} from './modules/profiles/mutations.js';
import {handleBookmarks} from './modules/bookmarks/routes.js';
import {handleProfileGraph} from './modules/profiles/routes.js';
import {handlePublicationWrites} from './modules/publications/routes.js';
import {handleSources} from './modules/feed/source-routes.js';
import {handleTimeline} from './modules/feed/timeline-routes.js';
const identity:Identity={id:'u_'+'a'.repeat(40),name:'Test',provider:'passkey'};
const mutate:SocialMutate=async()=>{throw Error('Unexpected mutation')};
function fixture(){let status=0;const req={method:'GET',headers:{}} as IncomingMessage;const res={writeHead:(code:number)=>{status=code},end:()=>{}} as unknown as ServerResponse;return {req,res,status:()=>status}}
const url=new URL('https://instance.example/api/social/unknown');
test('domain handlers preserve unrelated-route fallthrough',async()=>{
 const f=fixture();
 assert.equal(await handleBookmarks(f.req,f.res,url,'unknown','GET',identity,mutate,[]),false);
 assert.equal(await handleProfileGraph(f.req,f.res,url,'unknown','GET',identity,mutate),false);
 assert.equal(await handlePublicationWrites(f.req,f.res,url,'unknown','GET',identity,mutate),false);
 assert.equal(await handleSources(f.req,f.res,url,'unknown','GET',identity,mutate),false);
 assert.equal(await handleTimeline(f.req,f.res,url,'unknown','GET',identity,mutate,[],false),false);
 assert.equal(f.status(),0);
});
test('bookmark routes retain unsupported-method response',async()=>{
 const f=fixture();assert.equal(await handleBookmarks(f.req,f.res,url,'bookmarks','PATCH',identity,mutate,[]),true);assert.equal(f.status(),405);
});
test('profile graph route returns stats without writing',async()=>{
 const f=fixture();assert.equal(await handleProfileGraph(f.req,f.res,url,'stats','GET',identity,mutate),true);assert.equal(f.status(),200);
});
