import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const help=()=>readFile(new URL('../web/help.html',import.meta.url),'utf8');

test('landing and Help present one feed and preserve both demonstrations',async()=>{
 const html=await help();
 assert.match(html,/Follow a search like a creator/);
 assert.match(html,/Three steps\. That's it\./);
 assert.match(html,/Vinted search/);
 assert.match(html,/Your interest, your algorithm, your data/);
 assert.match(html,/Everything in a good place/);
 assert.match(html,/id="social"/);
 assert.match(html,/href="\/social\/follow"/);
 assert.match(html,/href="\/social\/create"/);
 assert.match(html,/Follow.*sources/i);
 assert.match(html,/id="manage-followed"/);
 assert.match(html,/individual update errors/);
 assert.doesNotMatch(html,/>Auction</);
 assert.match(html,/Substack|Bluesky/);
 assert.match(html,/Spotify|Apple Podcasts/);
 assert.match(html,/www\.myfaken\.ews/);
 assert.doesNotMatch(html,/repubblica\.it/i);
 const feedAt=html.indexOf('id="social"'),auctionAt=html.indexOf('id="searches"');
 assert.ok(feedAt>0&&auctionAt>feedAt,'Feed overview must precede search demo');
 assert.match(html,/<div class="wrap feed-jump"[^>]*>\s*<a href="#social"/);
 assert.match(html,/\.feed-jump\{[\s\S]*?flex-wrap:nowrap/);
 assert.match(html,/\.feed-jump a\{flex:0 0 auto;white-space:nowrap/);
 assert.doesNotMatch(html,/cdn\.simpleicons\.org/);
 for(const name of ['Substack','Bluesky','Mastodon','YouTube','Spotify','Apple Podcasts']){
  assert.ok(html.includes('aria-label="'+name+' logo"'),name+' icon should be embedded directly');
 }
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
 assert.ok(html.indexOf('feed-manifesto')<html.indexOf('id="searches"'));
});

test('bookmarklet works for search and source links',async()=>{
 const html=await help();
 assert.match(html,/One bookmarklet for everything you follow/);
 assert.match(html,/Send to SecondWatch/);
 assert.match(html,/share-target\?url=/);
 assert.match(html,/getSharedWebLink|share-target\?url=/);
 assert.doesNotMatch(html,/Open a Vinted catalog or brand page first.*return;/);
 assert.match(html,/Follow a source|followable sources/);
});

test('three-step guide is shared by sources and searches',async()=>{
 const html=await help();
 const steps=html.indexOf('id="how"');
 const auction=html.indexOf('id="searches"');
 assert.ok(steps>0 && auction>steps,'shared guide must come before the search tutorial');
 const shared=html.slice(steps,html.indexOf('</section>',steps));
 assert.match(shared,/Getting started · One feed/);
 assert.match(shared,/<h3>Copy or Share the URL<\/h3>/);
 assert.match(shared,/news site/);
 assert.match(shared,/Vinted search/);
 assert.match(shared,/same feed/);
 assert.match(shared,/supported sources and searches/);
 assert.match(html,/One bookmarklet for everything you follow/);
 assert.match(html,/Browser shortcuts · One feed/);
});

test('public login uses passkeys while legacy provider sign-in is recovery-only',async()=>{
 const server=await readFile(new URL('./server.ts',import.meta.url),'utf8');
 const auth=await readFile(new URL('./auth.ts',import.meta.url),'utf8');
 assert.doesNotMatch(server,/providers\.google\?'<a class="button" href="\/auth\/google"/);
 assert.doesNotMatch(server,/providers\.facebook\?'<a class="button secondary" href="\/auth\/facebook"/);
 assert.match(server,/Recover an existing account/);
 assert.match(server,/auth\/recover/);
 assert.match(server,/await oauthFinish\([\s\S]*?async id=>/);
 assert.match(server,/existing\.includes\(id\)/);
 assert.match(auth,/existingAccountOnly&&\!await existingAccountOnly\(id\)/);
 assert.match(auth,/\['google','facebook','passkey'\]/);
 const devices=await readFile(new URL('../social/devices.tsx',import.meta.url),'utf8');
 assert.match(devices,/Before signing out, register a passkey below/);
});

test('public Help and homepage auto-detect language and show local source logos',async()=>{
 const html=await help();
 const lang=await readFile(new URL('../web/i18n.js',import.meta.url),'utf8');
 assert.match(html,/src="\/i18n\.js"/);
 assert.match(lang,/navigator\.languages/);
 assert.match(lang,/secondwatch-language/);
 assert.match(lang,/sw-language-header/);
 assert.match(lang,/flags\[lang\]/);
 assert.match(html,/class="feed-source-grid"/);
 assert.doesNotMatch(html,/https:\/\/cdn\.simpleicons\.org/);
});

test('homepage quick start presents real self-hosting guides without fake live deployment',async()=>{
 const html=await help();
 const lang=await readFile(new URL('../web/i18n.js',import.meta.url),'utf8');
 const start=html.indexOf('id="self-host"');
 const finish=html.indexOf('id="get-started"');
 assert.ok(start>0&&finish>start,'self-hosting overview must appear before the final CTA');
 const section=html.slice(start,finish);
 for(const provider of ['Railway','Render','Fly.io','Coolify']){
  assert.match(section,new RegExp('<h3>'+provider.replace('.','\\.')+'</h3>'));
 }
 assert.match(section,/DEPLOY_RAILWAY\.md/);
 assert.match(section,/DEPLOY_DOCKER\.md/);
 assert.match(section,/GitHub-source template planned/);
 assert.match(section,/not yet a verified one-click installer/);
 assert.match(section,/PUBLIC_URL=https:\/\/your-domain/);
 assert.match(section,/WATCH_DATA_DIR=\/data/);
 assert.match(section,/SESSION_SECRET=your-private-secret/);
 assert.match(section,/ghcr\.io\/jesty\/secondwatch:main/);
 assert.match(section,/github\.com\/jesty\/VintedWatch\/blob\/main\/docs\/DEPLOY_RAILWAY\.md/);
 assert.doesNotMatch(section,/feature\/social-react-integration/);
 assert.match(section,/Each instance has its own data/);
 assert.match(lang,/SecondWatch sul tuo server · Avvio rapido/);
 assert.match(lang,/Ogni installazione richiede tre cose/);
 assert.match(html,/href="#self-host"/);
 assert.doesNotMatch(section,/href="https:\/\/railway\.com\/deploy\//);
});

test('WATCH_DATA_DIR is the preferred storage variable with a safe legacy fallback',async()=>{
 const source=await readFile(new URL('./multi-store.ts',import.meta.url),'utf8');
 const server=await readFile(new URL('./server.ts',import.meta.url),'utf8');
 const example=await readFile(new URL('../.env.example',import.meta.url),'utf8');
 assert.match(source,/process\.env\.WATCH_DATA_DIR\|\|process\.env\.VINTED_WATCH_DATA_DIR\|\|process\.env\.RAILWAY_VOLUME_MOUNT_PATH/);
 assert.match(server,/!process\.env\.WATCH_DATA_DIR&&!process\.env\.VINTED_WATCH_DATA_DIR/);
 assert.match(example,/WATCH_DATA_DIR=\.\/data/);
 assert.doesNotMatch(example,/^VINTED_WATCH_DATA_DIR=/m);
});

const home=()=>readFile(new URL('../web/home.html',import.meta.url),'utf8');
test('homepage and Help use independent templates',async()=>{
 const html=await help(),landing=await home();
 for(const id of ['manage-followed','shortcuts']){assert.ok(html.includes('id="'+id+'"'));assert.ok(!landing.includes('id="'+id+'"'));}
 assert.match(html,/The idea behind SecondWatch/);
 assert.doesNotMatch(landing,/The idea behind SecondWatch|SECONDWATCH · FOLLOW WHAT MATTERS/);
 assert.doesNotMatch(html,/id="tutorials"/);
 assert.match(landing,/id="tutorials"/);
 assert.match(landing,/Your interest,<br>Your algorithm,<br>Your data\./);
 assert.match(landing,/href="\/help#desktop"/);
 const server=await readFile(new URL('./server.ts',import.meta.url),'utf8');
 assert.match(server,/helpPage\(helpTemplate,identity\)/);
 assert.match(server,/helpPage\(homeTemplate,null\)/);
});
test('tutorial carousel synchronizes copy and animation with manual controls',async()=>{
 const html=await home();
 assert.match(html,/id="tutorials"/);
 assert.match(html,/data-demo-slide="news"/);
 assert.match(html,/data-demo-slide="search" id="searches" hidden/);
 assert.match(html,/animationiteration/);
 assert.match(html,/slides.forEach\(\(slide,i\)=>\{slide.hidden=i!==active\}\)/);
 assert.doesNotMatch(html,/id="demo(?:Pause|Previous|Next)"/);
 assert.match(html,/data-demo-select="2"/);
 assert.match(html,/prefers-reduced-motion/);
 assert.match(html,/data-demo-slide="publish" id="publish" hidden/);
 assert.match(html,/publishReplay/);
 assert.ok(html.indexOf("And you can publish, too")>html.indexOf('id="tutorials"'));
});

test('tutorial animations pause and resume on stage activation without restarting',async()=>{
 const html=await home();
 assert.match(html,/function togglePlayback\(index\)/);
 assert.match(html,/animation-play-state:paused!important/);
 assert.match(html,/feedbackTimer=setTimeout\(\(\)=>el.classList.remove\('visible'\),1000\)/);
 assert.match(html,/index===active&&!paused&&!reduced.matches/);
 assert.match(html,/stage.addEventListener\('keydown'/);
});
