import test from 'node:test';
import assert from 'node:assert/strict';
import {readTheme,applyTheme,subscribeTheme,remainingDemoSeconds,startDemoTimer,subscribeMenuViewport,subscribeNetwork} from '../social/hooks/browser-lifecycle.js';

test('theme preserves shared storage precedence, legacy fallback and blocked storage',()=>{
 const storage=(values:Record<string,string>)=>({getItem:(key:string)=>values[key]??null});
 assert.equal(readTheme(storage({'secondwatch-theme':'light','secondwatch-feed-theme':'dark'})),false);
 assert.equal(readTheme(storage({'secondwatch-feed-theme':'dark'})),true);
 assert.equal(readTheme({getItem:()=>{throw Error('blocked')}}),false);
 const attrs:string[][]=[],writes:string[][]=[];
 const doc={documentElement:{dataset:{}},querySelector:()=>({setAttribute:(...args:string[])=>attrs.push(args)})} as unknown as Document;
 applyTheme(true,doc,{setItem:(...args:string[])=>{writes.push(args)}});
 assert.equal(doc.documentElement.dataset.secondwatchTheme,'dark');
 assert.deepEqual(attrs,[['content','#201729']]);assert.deepEqual(writes,[['secondwatch-theme','dark']]);
 applyTheme(false,doc,{setItem:()=>{throw Error('blocked')}});
 assert.equal(doc.documentElement.dataset.secondwatchTheme,'light');
});
test('theme and network subscriptions respond only to relevant events and clean up',()=>{
 const target=new EventTarget(),themes:boolean[]=[],offline:boolean[]=[];let reloads=0;
 const stopTheme=subscribeTheme(v=>themes.push(v),target as unknown as Window);
 const stopNetwork=subscribeNetwork(()=>reloads++,v=>offline.push(v),target as unknown as Window);
 const emit=(key:string,newValue:string)=>target.dispatchEvent(Object.assign(new Event('storage'),{key,newValue}));
 emit('other','dark');emit('secondwatch-theme','dark');emit('secondwatch-theme','light');
 target.dispatchEvent(new Event('online'));target.dispatchEvent(new Event('offline'));
 stopTheme();stopNetwork();emit('secondwatch-theme','dark');target.dispatchEvent(new Event('online'));
 assert.deepEqual(themes,[true,false]);assert.deepEqual(offline,[true]);assert.equal(reloads,1);
});
test('demo timer rounds up, expires and releases its interval',t=>{
 assert.equal(remainingDemoSeconds(1001,0),2);assert.equal(remainingDemoSeconds(0,1000),0);
 t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
 const values:number[]=[];let expired=0;
 const stop=startDemoTimer(()=>2500,n=>values.push(n),()=>expired++);
 t.mock.timers.tick(1000);t.mock.timers.tick(1000);stop();t.mock.timers.tick(1000);
 assert.deepEqual(values,[2,1,0]);assert.equal(expired,1);
});
test('menu viewport follows resize and scroll and removes listeners',()=>{
 const viewport=Object.assign(new EventTarget(),{offsetTop:10,height:500});
 const target=Object.assign(new EventTarget(),{visualViewport:viewport,innerHeight:900});
 const element={style:{maxHeight:''},getBoundingClientRect:()=>({top:100})};
 const stop=subscribeMenuViewport(element as unknown as HTMLElement,target as unknown as Window);
 assert.equal(element.style.maxHeight,'398px');
 viewport.height=200;viewport.dispatchEvent(new Event('scroll'));assert.equal(element.style.maxHeight,'98px');
 viewport.height=20;target.dispatchEvent(new Event('resize'));assert.equal(element.style.maxHeight,'0px');
 stop();viewport.height=500;viewport.dispatchEvent(new Event('resize'));assert.equal(element.style.maxHeight,'0px');
});
