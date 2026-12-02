import test from 'node:test';
import assert from 'node:assert/strict';
import {blockedUrl,validateBlacklist} from './url-blacklist.js';
test('domain rules include subdomains but not lookalike domains',()=>{for(const rule of ['example.com','*.example.com']){assert.ok(blockedUrl([rule],'https://example.com'));assert.ok(blockedUrl([rule],'https://a.example.com/feed'));assert.equal(blockedUrl([rule],'https://notexample.com'),false);assert.equal(blockedUrl([rule],'https://example.com.evil.net'),false)}});
test('URL wildcard rules distinguish paths',()=>{const r=['https://example.com/private/*'];assert.ok(blockedUrl(r,'https://EXAMPLE.COM/private/a'));assert.equal(blockedUrl(r,'https://example.com/public/a'),false);assert.ok(blockedUrl(r,null,'https://example.com/private/b'))});
test('blacklist validates bounds and deduplicates rules',()=>{assert.deepEqual(validateBlacklist([' example.com ','example.com']),['example.com']);assert.throws(()=>validateBlacklist(['']));assert.throws(()=>validateBlacklist(['a b']));assert.throws(()=>validateBlacklist(Array(201).fill('example.com')))});
