import test from 'node:test';
import assert from 'node:assert/strict';
import {shareUrl,shareText,shareDestinations} from './post-share.js';
test('valid share links only',()=>{assert.equal(shareUrl('/post/1','https://example.com'),'https://example.com/post/1');assert.equal(shareUrl('javascript:alert(1)'),'');assert.equal(shareUrl('https://a:b@example.com'),'')});
test('destinations encode title and URL without injection',()=>{const p={title:'News & updates',url:'https://example.com/?a=1&b=2'};const links=shareDestinations(p);assert.equal(new URL(links[0].href).searchParams.get('u'),p.url);assert.equal(new URL(links[1].href).searchParams.get('url'),p.url);for(const d of links.slice(2))assert.equal(new URL(d.href).searchParams.get('text'),shareText(p))});
