import test from 'node:test';
import assert from 'node:assert/strict';
import {DEMO_FEEDS,DEMO_SEARCHES,demoSystemSearchUrls,isDemoSystemFeed} from './demo-presets.js';
test('demo system sources remain independent of temporary account subscriptions',()=>{assert.equal(DEMO_FEEDS.length,5);assert.equal(DEMO_SEARCHES.length,2);assert.deepEqual(demoSystemSearchUrls(false),[]);const urls=demoSystemSearchUrls(true).map(u=>new URL(u));assert.equal(urls.length,2);assert.deepEqual(urls.map(u=>u.searchParams.get('catalog[]')),['2312','4874']);assert.deepEqual(urls.map(u=>u.searchParams.get('search_text')),['open source books','pikachu']);assert.ok(DEMO_FEEDS.every(f=>isDemoSystemFeed(f.url)));assert.equal(isDemoSystemFeed('https://example.com/feed'),false)});
