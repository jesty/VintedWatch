import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const help=()=>readFile(new URL('../web/help.html',import.meta.url),'utf8');

test('landing and Help keep Vinted Auction guide and add a distinct Feed journey',async()=>{
 const html=await help();
 assert.match(html,/Your saved searches/);
 assert.match(html,/Three steps\. That's it\./);
 assert.match(html,/Search on Vinted/);
 assert.match(html,/Your interest, your algorithm, your data/);
 assert.match(html,/Everything in a good place/);
 assert.match(html,/id="social"/);
 assert.match(html,/href="\/social\/follow"/);
 assert.match(html,/href="\/social\/create"/);
 assert.match(html,/Follow.*sources/i);
 assert.match(html,/Substack|Bluesky/);
 assert.match(html,/Spotify|Apple Podcasts/);
 assert.match(html,/www\.myfaken\.ews/);
 assert.doesNotMatch(html,/repubblica\.it/i);
 const feedAt=html.indexOf('id="social"'),auctionAt=html.indexOf('id="auction"');
 assert.ok(feedAt>0&&auctionAt>feedAt,'Feed must appear before the Auction section');
 assert.match(html,/<div class="wrap feed-jump"[^>]*>\s*<a href="#social"/);
 assert.match(html,/\.feed-jump\{[\s\S]*?flex-wrap:nowrap/);
 assert.match(html,/\.feed-jump a\{flex:0 0 auto;white-space:nowrap/);
 assert.match(html,/src="https:\/\/cdn\.simpleicons\.org\//);
 assert.match(html,/id="feedDemo"/);
 assert.match(html,/id="feedDemoReplay"/);
 assert.match(html,/feed-demo-news/);
 assert.match(html,/feed-demo-sharesheet/);
 assert.match(html,/feed-demo-added/);
 assert.match(html,/@keyframes sw-feed-share/);
 assert.match(html,/prefers-reduced-motion/);
});

test('landing distinguishes working Feed features from future open-source and ad goals',async()=>{
 const html=await help();
 assert.match(html,/RSS, Atom and JSON Feed/);
 assert.match(html,/Planned · Not yet publicly released/);
 assert.match(html,/Future concept · Not available yet/);
 assert.match(html,/Algorithm controls planned/);
 assert.match(html,/Public feeds available · Export tools planned/);
 assert.match(html,/not affiliated with Vinted/i);
});

test('public Feed page describes its open-web mission as a project viewpoint',async()=>{
 const html=await help();
 assert.match(html,/WHY WE'RE BUILDING THIS/);
 assert.match(html,/We believe today's social platforms/);
 assert.match(html,/platform capitalism to absorb the open web/);
 assert.match(html,/our small attempt to put things back where they belong/);
 assert.match(html,/Not a promise to change the internet overnight/);
 assert.ok(html.indexOf('feed-manifesto')<html.indexOf('id="auction"'));
});

test('bookmarklet works for both Auction search links and Feed shares',async()=>{
 const html=await help();
 assert.match(html,/One bookmarklet for Auction and Feed/);
 assert.match(html,/Send to SecondWatch/);
 assert.match(html,/share-target\?url=/);
 assert.match(html,/getSharedWebLink|share-target\?url=/);
 assert.doesNotMatch(html,/Open a Vinted catalog or brand page first.*return;/);
 assert.match(html,/Follow a source|followable sources/);
});

test('three-step guide is shared by Feed and Auction, not only Vinted',async()=>{
 const html=await help();
 const steps=html.indexOf('id="how"');
 const auction=html.indexOf('id="auction"');
 assert.ok(steps>0 && auction>steps,'shared guide must come before the Auction tutorial');
 const shared=html.slice(steps,html.indexOf('</section>',steps));
 assert.match(shared,/Getting started · Feed \+ Auction/);
 assert.match(shared,/<h3>Copy or Share the URL<\/h3>/);
 assert.match(shared,/news site/);
 assert.match(shared,/Vinted search/);
 assert.match(shared,/<strong>Feed<\/strong>/);
 assert.match(shared,/<strong>Auction<\/strong>/);
 assert.match(html,/One bookmarklet for Auction and Feed/);
 assert.match(html,/Browser shortcuts · Feed &amp; Auction/);
});
