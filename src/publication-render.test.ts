import test from 'node:test';
import assert from 'node:assert/strict';
import {escapeHtml,postItems} from './modules/publications/render.js';
import {defaultAlgorithm} from './shared/feed-algorithm.js';
import type {SocialUser} from './modules/feed/types.js';
test('publication renderer preserves escaping of untrusted text',()=>{
 assert.equal(escapeHtml('<script>"&</script>'), '&lt;script&gt;&quot;&amp;&lt;/script&gt;');
});
test('publication projection preserves stable permalink and disclosure metadata',()=>{
 const id='u_'+'a'.repeat(40),pid='12345678-1234-1234-1234-123456789abc';
 const user:SocialUser={version:1,profile:{nick:'Author',displayName:'Author',bio:'',link:''},posts:[{id:pid,type:'post',title:'Title',text:'Text',image:null,link:null,createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z',ageRating:16,adv:true,aiGenerated:true}],sources:[],seen:[],read:[],algorithm:defaultAlgorithm()};
 const [item]=postItems(id,user);assert.equal(new URL(item.link).pathname,'/social/u/'+id.slice(2)+'/post/'+pid);assert.equal(item.id,pid);assert.equal(item.ageRating,16);assert.equal(item.adv,true);assert.equal(item.aiGenerated,true);assert.equal(item.author,'Author');
});
