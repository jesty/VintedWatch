import {test} from 'node:test';
import assert from 'node:assert/strict';
import {appendPush,batchDue,batchMessage,pushInterval} from './push-batch.js';
test('push batch deadline is fixed at first event, including after serialization',()=>{
 let b=appendPush(undefined,{key:'source:a',name:'News',count:1,kind:'feed'},1000);
 b=appendPush(b,{key:'source:a',name:'News',count:2,kind:'feed'},200000);
 b=appendPush(b,{key:'comment',name:'',count:1,kind:'comment',post:'https://example.com/post'},250000);
 b=JSON.parse(JSON.stringify(b));assert.equal(b.first,1000);assert.equal(batchDue(b,5,300999),false);assert.equal(batchDue(b,5,301000),true);
 assert.equal(batchMessage(b.events).body,'4 new updates · 3 feed updates, 1 comment');
 assert.equal(batchDue(b,0,1000),true);assert.equal(batchDue({...b,retryAt:400000},5,301000),false);
});
test('push intervals and single event destinations',()=>{for(const n of [0,5,15,30,60])assert.equal(pushInterval(n),n);assert.throws(()=>pushInterval(7));assert.throws(()=>pushInterval('5'));assert.equal(batchMessage([{key:'c',name:'',kind:'comment',count:1}]).path,'/social/notifications')});
