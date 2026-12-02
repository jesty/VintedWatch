import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverOEmbed,providerOEmbed,extractPreview,mergeOEmbed} from './link-preview.js';
test('oEmbed discovery handles relative URLs, entities and JSON only',()=>{
 assert.equal(discoverOEmbed('<link rel="alternate" type="application/json+oembed" href="/embed?url=x&amp;format=json">','https://example.com/article'),'https://example.com/embed?url=x&format=json');
 assert.equal(discoverOEmbed('<link rel="alternate" type="text/xml+oembed" href="/embed">','https://example.com/'),'');
 assert.equal(discoverOEmbed('<link rel="alternate" type="application/json+oembed" href="http://127.0.0.1/embed">','https://example.com/'),'');
});
test('existing metadata wins, oEmbed supplies missing image without embedding HTML',()=>{
 const og=extractPreview('<meta property="og:title" content="Article"><meta name="description" content="Description">','https://example.com/');
 assert.deepEqual(mergeOEmbed(og,{title:'Other',thumbnail_url:'https://example.org/photo.jpg',html:'<script>bad()</script>'},'https://example.com/'),{title:'Article',description:'Description',image:'https://example.org/photo.jpg'});
 const withImage=extractPreview('<meta property="og:image" content="/cover.jpg">','https://example.com/');
 assert.equal(mergeOEmbed(withImage,{thumbnail_url:'https://example.org/other.jpg'},'https://example.com/').image,'https://example.com/cover.jpg');
 assert.equal(mergeOEmbed(og,{type:'photo',url:'http://192.168.1.1/photo'},'https://example.com/').image,'');
 assert.equal(mergeOEmbed(og,{type:'photo',url:'https://example.org/photo'},'https://example.com/').image,'https://example.org/photo');
});
test('known provider fallback matches exact host and encodes the URL',()=>{
 const url='https://youtu.be/abcdef?x=1&y=2';
 const endpoint=new URL(providerOEmbed(url));assert.equal(endpoint.hostname,'www.youtube.com');assert.equal(endpoint.searchParams.get('url'),url);
 assert.equal(providerOEmbed('https://youtube.com.example.org/video'),'');
});
