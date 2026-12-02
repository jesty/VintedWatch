import {spawn,type ChildProcess} from 'node:child_process';
import {fileURLToPath} from 'node:url';
// Resolve the provider-assigned HTTPS origin before importing any application module.
if(!process.env.PUBLIC_URL){
 if(process.env.RENDER_EXTERNAL_URL)process.env.PUBLIC_URL=process.env.RENDER_EXTERNAL_URL;
 else if(process.env.RAILWAY_PUBLIC_DOMAIN)process.env.PUBLIC_URL='https://'+process.env.RAILWAY_PUBLIC_DOMAIN;
 else if(process.env.FLY_APP_NAME)process.env.PUBLIC_URL='https://'+process.env.FLY_APP_NAME+'.fly.dev';
}
if(process.env.RENDER_EXTERNAL_URL||process.env.RAILWAY_PUBLIC_DOMAIN||process.env.FLY_APP_NAME){
 process.env.HOST||='0.0.0.0';
 if(!process.env.SESSION_SECRET||process.env.SESSION_SECRET.length<32)throw Error('Cloud deployment requires a stable SESSION_SECRET of at least 32 characters');
}
const role=process.env.SERVICE_ROLE||'all';
if(!['all','web','scraper'].includes(role))throw Error('SERVICE_ROLE must be all, web or scraper');
type Role='web'|'scraper';
const children=new Map<Role,ChildProcess>(),restarts=new Map<Role,ReturnType<typeof setTimeout>>();
let stopping=false,exitCode=0;
const group=process.platform!=='win32';
function signal(child:ChildProcess,sig:NodeJS.Signals){if(!child.pid)return;try{if(group)process.kill(-child.pid,sig);else child.kill(sig)}catch{}}
function start(kind:Role,delay=1000){
 if(stopping)return;
 const entry=fileURLToPath(new URL(kind==='web'?'./server.ts':'./scraper-worker.ts',import.meta.url));
 const started=Date.now();
 const env:NodeJS.ProcessEnv={...process.env,SERVICE_ROLE:kind};
 if(kind==='scraper')for(const key of ['SESSION_SECRET','SETUP_TOKEN','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','FACEBOOK_APP_ID','FACEBOOK_APP_SECRET','RAILWAY_TOKEN','GITHUB_TOKEN'])delete env[key];
 const child=spawn(process.execPath,['--import','tsx',entry],{stdio:['ignore','inherit','inherit'],detached:group,env});
 children.set(kind,child);
 console.info('Supervisor started '+kind+' pid='+child.pid);
 child.once('error',e=>console.error('Supervisor '+kind+' spawn error',e));
 child.once('exit',(code,sig)=>{
  // Kill remaining descendants (including Chromium) before starting a replacement.
  signal(child,'SIGKILL');children.delete(kind);
  console.warn('Supervisor '+kind+' exited code='+code+' signal='+sig);
  if(stopping){if(!children.size)process.exit(exitCode);return}
  if(kind==='web'){shutdown(code||1);return}
  const wait=Date.now()-started>60000?1000:Math.min(delay*2,30000);
  restarts.set(kind,setTimeout(()=>{restarts.delete(kind);start(kind,wait)},delay));
 });
}
function shutdown(code=0){
 if(stopping)return;stopping=true;exitCode=code;
 for(const t of restarts.values())clearTimeout(t);
 for(const child of children.values())signal(child,'SIGTERM');
 if(!children.size)process.exit(exitCode);
 setTimeout(()=>{for(const child of children.values())signal(child,'SIGKILL');process.exit(exitCode)},10000);
}
process.once('SIGINT',()=>shutdown());process.once('SIGTERM',()=>shutdown());
if(role!=='scraper')start('web');
if(role!=='web'&&process.env.SCAN_PAUSED!=='true')start('scraper');
if(role==='scraper'&&process.env.SCAN_PAUSED==='true'){console.info('Scraper disabled by SCAN_PAUSED');setInterval(()=>{},60000)}
