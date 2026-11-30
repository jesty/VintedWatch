import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auctionFeeds} from './auction-feed.js';
import {integrate} from './merge.js';
import type {Item,Watch} from './model.js';
const at='2026-11-30T12:00:00.000Z',later='2026-11-30T13:00:00.000Z';
const item=(id:string):Item=>({id,title:id,url:'https://www.vinted.it/items/'+id,firstSeen:at,price:'€5'});
const watch=(name:string):Watch=>({id:name,name,url:'https://www.vinted.it/catalog?search_text='+name,latest:[],seenIds:[],initialized:false});
test('one post per scan, one feed per search, stable batch on rescan',()=>{
 const first=integrate(watch('a'),[item('1'),item('2')],at).watch;
 const next=integrate(first,[item('1'),item('2'),item('3')],later).watch;
 const feeds=auctionFeeds([next,next,integrate(watch('b'),[item('1')],later).watch]);
 assert.equal(feeds.length,2);
 assert.deepEqual(feeds[0].items.map(x=>x.slides.map(s=>s.id)),[['3'],['1','2']]);
 assert.equal(feeds[0].items[1].id,auctionFeeds([first])[0].items[0].id);
 assert.equal(feeds[0].items[0].slides[0].description,'€5');
 assert.equal(auctionFeeds([]).length,0);
});
test('legacy results grouped without guessing scans',()=>{
 const old={...watch('a'),latest:[item('1'),item('2')]};
 assert.equal(auctionFeeds([old])[0].items.length,1);
 assert.equal(auctionFeeds([old])[0].items[0].slides.length,2);
});
