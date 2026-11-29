import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseExternalUrl} from './external-feed.js';

test('Substack publication becomes public RSS source',()=>{
 const s=parseExternalUrl('https://writer.substack.com/');
 assert.equal(s.kind,'substack');assert.equal(s.canonical,'writer.substack.com');
});
test('Mastodon profile recognizes remote instance',()=>{
 const s=parseExternalUrl('https://mastodon.social/@author');
 assert.equal(s.kind,'mastodon');assert.equal(s.name,'@author@mastodon.social');
});
test('Bluesky identifies an author profile',()=>{
 const s=parseExternalUrl('https://bsky.app/profile/example.bsky.social');
 assert.equal(s.kind,'bluesky');assert.equal(s.canonical,'example.bsky.social');
});
test('Apple podcast URLs use their stable collection id',()=>{
 const s=parseExternalUrl('https://podcasts.apple.com/us/podcast/a-show/id12345678');
 assert.equal(s.kind,'podcast');assert.equal(s.canonical,'apple:12345678');
});
test('Reject localhost, insecure URL and proprietary podcast links',()=>{
 assert.throws(()=>parseExternalUrl('http://mastodon.social/@author'));
 assert.throws(()=>parseExternalUrl('https://localhost/@author'));
 assert.throws(()=>parseExternalUrl('https://open.spotify.com/show/abc'));
 assert.throws(()=>parseExternalUrl('https://music.amazon.com/podcasts/abc'));
});
