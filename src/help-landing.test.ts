import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const help=()=>readFile(new URL('../web/help.html',import.meta.url),'utf8');

test('Help is task-oriented and preserves both animations',async()=>{const html=await help();for(const id of ['how','social','searches','timeline','manage-followed','publish','shortcuts','account','troubleshooting','self-host']){assert.ok(html.includes('id="'+id+'"'));assert.ok(html.includes('href="#'+id+'"'));}assert.match(html,/class="help-index"/);assert.match(html,/id="feedDemoReplay"/);assert.match(html,/id="storyReplay"/);assert.match(html,/id="bookmarklet"/);assert.match(html,/individual update errors/);assert.match(html,/RSS, Atom and JSON Feed/);assert.match(html,/<details><summary>/);assert.doesNotMatch(html,/Everything in a good place|The idea behind ownsfera|>Auction</);});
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
 assert.match(auth,/['"]passkey['"]/);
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
 const html=await home();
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
 assert.match(section,/ghcr\.io\/jesty\/ownsfera:main/);
 assert.match(section,/github\.com\/jesty\/ownsfera\/blob\/main\/docs\/DEPLOY_RAILWAY\.md/);
 assert.doesNotMatch(section,/feature\/social-react-integration/);
 assert.match(section,/Each instance has its own data/);
 assert.match(lang,/ownsfera sul tuo server · Avvio rapido/);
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
 assert.match(html,/class="help-index"/);
 assert.doesNotMatch(landing,/The idea behind ownsfera|ownsfera · FOLLOW WHAT MATTERS/);
 assert.doesNotMatch(html,/id="tutorials"/);
 assert.match(landing,/id="tutorials"/);
 assert.match(landing,/Your interest,<br>Your algorithm,<br>Your data\./);
 assert.match(landing,/href="\/help#desktop"/);
 const server=await readFile(new URL('./server.ts',import.meta.url),'utf8');
 assert.match(server,/helpPage\(helpTemplate,identity,true\)/);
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

test('mobile install invitation is shared without prompting installed apps',async()=>{const script=await readFile(new URL('../web/install-app.js',import.meta.url),'utf8');for(const file of ['social.html']){const html=await readFile(new URL('../web/'+file,import.meta.url),'utf8');assert.match(html,/src="\/install-app.js"/);}assert.ok(!(await home()).includes('src="/install-app.js"'));assert.match(script,/beforeinstallprompt/);assert.match(script,/appinstalled/);assert.match(script,/display-mode: standalone/);assert.match(script,/navigator.standalone===true/);assert.match(script,/7\*86400000/);});

test('Help omits direct follow and legacy recovery action links',async()=>{const html=await help();assert.doesNotMatch(html,/href="\/social\/follow"/);const server=await readFile(new URL('./server.ts',import.meta.url),'utf8');assert.match(server,/!isHelp&&\(providers.google\|\|providers.facebook\)/);});

test("Vinted brand icon appears in both public templates",async()=>{for(const html of [await home(),await help()])assert.match(html,/aria-label="Vinted logo"/);});

test('public pages and Hetzner setup use the canonical repository and contribution links',async()=>{
 for(const path of ['../site/index.html','../site/help.html','../web/help.html','../web/home.html','../deploy/hetzner/cloud-init.yaml']){const html=await readFile(new URL(path,import.meta.url),'utf8');assert.doesNotMatch(html,new RegExp('jesty(?:/|%2F|[.]github[.]io/)VintedWatch','i'))}
 const landing=await readFile(new URL('../site/index.html',import.meta.url),'utf8');assert.ok(landing.includes('id="contribute"'));assert.ok(landing.includes('href="https://github.com/jesty/ownsfera"'));assert.ok(landing.includes('href="https://github.com/jesty/ownsfera/issues"'));
 const login=await home();assert.ok(login.includes('href="https://ownsfera.com/"'));
});
