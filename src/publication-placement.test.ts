import test from 'node:test';
import assert from 'node:assert/strict';
import {storyItems,timelineItems,profilePublications} from './publication-placement.js';
const items=[{id:'p1',type:'post' as const},{id:'p2',type:'post' as const},{id:'p3',type:'post' as const},{id:'s1',type:'story' as const},{id:'legacy'},{id:'s2',type:'story' as const}];
test('personal stories and timeline are mutually exclusive, without recent posts hiding stories',()=>{assert.deepEqual(storyItems('user',items).map(i=>i.id),['s1','s2']);assert.deepEqual(timelineItems('user',items).map(i=>i.id),['p1','p2','p3','legacy']);});
test('external feed previews retain previous behavior',()=>{for(const kind of ['rss','bluesky','auction'] as const){assert.deepEqual(storyItems(kind,items),items.slice(0,3));assert.deepEqual(timelineItems(kind,items),items)}});
test('profile tabs isolate stories and posts including legacy posts',()=>{assert.deepEqual(profilePublications(items,'story'),storyItems('user',items));assert.deepEqual(profilePublications(items,'post'),timelineItems('user',items));});
