import {spawn,type ChildProcess} from 'node:child_process';
import {fileURLToPath} from 'node:url';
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
 const child=spawn(process.execPath,['--import','tsx',entry],{stdio:['ignore','inherit','inherit'],detached:group,env:{...process.env,SERVICE_ROLE:kind}});
 children.set(kind,child);
 console.info('Supervisor started '+kind+' pid='+child.pid);
 child.once('error',e=>console.error('Supervisor '+kind+' spawn error',e));
 child.once('close',(code,sig)=>{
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
