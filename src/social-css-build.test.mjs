import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assembleSocialCss} from '../scripts/build-social-css.mjs';
test('assembled shared CSS matches the checked-in public asset byte for byte',async()=>{
 const css=await assembleSocialCss();
 assert.equal(css,await readFile(new URL('../web/social.css',import.meta.url),'utf8'));
 assert.match(css,/\.sw-public-post/);
 assert.match(css,/\.sw-story-view/);
});
test('generated public profile and private app retain the shared stylesheet URL',async()=>{
 for(const path of ['../src/modules/publications/render.ts','../web/social.html']){
 const source=await readFile(new URL(path,import.meta.url),'utf8');assert.match(source,/href=["']\/social\.css(?:\?[^"']*)?["']/);
 }
});
