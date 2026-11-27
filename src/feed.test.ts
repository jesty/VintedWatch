import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mergedFeed} from './feed.js';
import type {Database,Item,Watch} from './model.js';
const makeItem=(id:string, date:string):Item=>({id,url:`https://www.vinted.it/items/${id}`,title:id,firstSeen:date});
const makeWatch=(id:string,latest:Item[]):Watch=>({id,name:id,url:`https://www.vinted.it/catalog?search_text=${id}`,latest,seenIds:[],initialized:true});
test('mixes saved searches by detection timestamp, de-duplicates items',()=>{
 const db:Database={version:1,watches:[
  makeWatch('a',[makeItem('1','2026-11-23T11:00:00Z'),makeItem('3','2026-11-23T09:00:00Z')]),
  makeWatch('b',[makeItem('2','2026-11-23T12:00:00Z'),makeItem('1','2026-11-23T11:00:00Z')])]};
 assert.deepEqual(mergedFeed(db).map(x=>x.item.id),['2','1','3']);
 assert.deepEqual(mergedFeed(db,new Set(['a'])).map(x=>x.item.id),['1','3']);
 assert.deepEqual(mergedFeed(db,new Set()).map(x=>x.item.id),[]);
 assert.deepEqual(mergedFeed(db).slice(1,3).map(x=>x.item.id),['1','3']);
});
