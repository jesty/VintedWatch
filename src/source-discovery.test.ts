import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverSources,sourceFromUrl,spotifyMatches,youtubeChannelIdFromHtml} from './modules/feed/discovery.js';
const unexpected=async()=>{throw Error('Unexpected local profile lookup')};
test('known publication and direct YouTube channels resolve without network discovery',async()=>{
 assert.deepEqual(await discoverSources('https://www.repubblica.it/',unexpected),[{url:'https://www.repubblica.it/rss/homepage/rss2.0.xml',name:'la Repubblica · Homepage'}]);
 const id='UC'+'a'.repeat(22);const found=await discoverSources('https://www.youtube.com/channel/'+id,unexpected);assert.equal(found[0].url,'https://www.youtube.com/feeds/videos.xml?channel_id='+id);
});
test('local discovery requests only the resolved profile identity',async()=>{
 const id='a'.repeat(40);const previous=process.env.PUBLIC_URL;
 process.env.PUBLIC_URL='https://instance.example';
 try{
  const found=await discoverSources('https://instance.example/social/u/'+id+'/',async owner=>{assert.equal(owner,'u_'+id);return 'Local author'});
  assert.equal(found[0].name,'Local author');
 }finally{if(previous===undefined)delete process.env.PUBLIC_URL;else process.env.PUBLIC_URL=previous}
});
test('source discovery preserves canonical social URLs and exact podcast matching',()=>{
 assert.equal(sourceFromUrl('https://example.org/@alice/123').url,'https://example.org/@alice.rss');
 assert.equal(sourceFromUrl('https://bsky.app/profile/alice.example/post/abc').url,'https://bsky.app/profile/alice.example');
 assert.deepEqual(spotifyMatches('Example', [{kind:'podcast',feedUrl:'https://example.org/rss',collectionName:'Example other'}]),[]);
 assert.equal(youtubeChannelIdFromHtml('<meta itemprop="channelId" content="UC'+'a'.repeat(22)+'">'),'UC'+'a'.repeat(22));
});
