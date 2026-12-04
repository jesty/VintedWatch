import test from 'node:test';
import assert from 'node:assert/strict';
import {syncEdges,socialStats,followersOf,followingOf} from './modules/profiles/stats.js';
test('social graph maintains both directions and deduplicates follows',()=>{
 const a='u_'+'a'.repeat(40),b='u_'+'b'.repeat(40),c='u_'+'c'.repeat(40);
 try{
 syncEdges(a,new Set([b,c,b]));assert.equal(socialStats(a).following,2);assert.equal(socialStats(b).followers,1);assert.ok(followersOf(c)?.has(a));
 syncEdges(a,new Set([c]));assert.equal(socialStats(b).followers,0);assert.equal(socialStats(a).following,1);assert.ok(followingOf(a)?.has(c));
 syncEdges(a,new Set());assert.equal(socialStats(c).followers,0);assert.equal(socialStats(a).following,0);
 }finally{syncEdges(a,new Set())}
});
