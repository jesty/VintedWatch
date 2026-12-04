import test from 'node:test';
import assert from 'node:assert/strict';

test('frontend bootstrap ignores an absent private root and handles invalid public story data', async t=>{
 const seen=[];
 const root={};
 const data={textContent:'{invalid json'};
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{configurable:true,value:{
  getElementById(id){
   seen.push(id);
   if(id==='public-stories-root')return root;
   if(id==='public-stories-data')return data;
   return null;
  }
 }});
 const warn=t.mock.method(console,'warn',()=>{});
 try{
  await import('../social/main.tsx');
  assert.deepEqual(seen,['social-root','public-stories-root','public-stories-data']);
  assert.equal(warn.mock.callCount(),1);
  assert.equal(warn.mock.calls[0].arguments[0],'Public stories unavailable');
  assert.ok(warn.mock.calls[0].arguments[1] instanceof SyntaxError);
 }finally{
  if(previous)Object.defineProperty(globalThis,'document',previous);
  else Reflect.deleteProperty(globalThis,'document');
 }
});
