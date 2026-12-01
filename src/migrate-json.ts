// Temporary upgrade module: remove only after all installations have migrated.
import {readFile,readdir,stat,statfs} from 'node:fs/promises';
import {join} from 'node:path';
import {database,metadata,setMetadata,transaction,putRecord,writeSocial,writeLedger,readSocial,readLedger,getRecord} from './sqlite-store.js';
const validId=/^u_[a-f0-9]{40}$/;
async function names(path:string){try{return await readdir(path)}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return [];throw e}}
type Import={kind:'watch-user'|'shared'|'social'|'ledger'|'settings';id:string;path:string};
export async function migrateJson(root:string){
 if(metadata('json_import_v1')==='complete')return;
 const files:Import[]=[];
 const add=async(kind:Import['kind'],id:string,path:string)=>{try{if((await stat(path)).isFile())files.push({kind,id,path})}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}};
 await add('shared','searches',join(root,'shared','searches.json'));
 for(const id of await names(join(root,'users')))if(validId.test(id))await add('watch-user',id,join(root,'users',id,'state.json'));
 for(const name of await names(join(root,'social','users')))if(name.endsWith('.json')&&validId.test(name.slice(0,-5)))await add('social',name.slice(0,-5),join(root,'social','users',name));
 for(const name of await names(join(root,'shared','comments')))if(/^[a-f0-9]{64}\.json$/.test(name))await add('ledger',name.slice(0,-5),join(root,'shared','comments',name));
 for(const name of ['adsense-settings','feed-reads'])await add('settings',name,join(root,'social',name+'.json'));
 let bytes=0;for(const f of files)bytes+=(await stat(f.path)).size;
 const fs=await statfs(root);if(files.length&&fs.bavail*fs.bsize<bytes*3+5_000_000)throw Error('Insufficient volume space for SQLite migration; original JSON files preserved');
 // No requests or background writers are started until this transaction commits.
 const d=database();d.exec('BEGIN IMMEDIATE');
 try{
  if(metadata('json_import_v1')==='complete'){d.exec('COMMIT');return}
  for(const f of files){
   const value=JSON.parse(await readFile(f.path,'utf8'));
   if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid migration record: '+f.path);
   if(f.kind==='social'){
    if(!value.profile||!Array.isArray(value.posts)||!Array.isArray(value.sources))throw Error('Invalid social record: '+f.path);
    const normalized={...value,read:Array.isArray(value.read)?[...new Set(value.read)]:[]};
    writeSocial(f.id,normalized);
    const restored=readSocial<typeof normalized>(f.id);
    if(!restored||JSON.stringify(restored.posts)!==JSON.stringify(normalized.posts)||JSON.stringify(restored.sources)!==JSON.stringify(normalized.sources)||JSON.stringify(restored.read)!==JSON.stringify(normalized.read))throw Error('Social migration verification failed: '+f.id);
   }else if(f.kind==='ledger'){
    if(!Array.isArray(value.comments)||!value.nonces)throw Error('Invalid comment ledger: '+f.path);
    writeLedger(f.id,value);const restored=readLedger<typeof value>(f.id);
    if(JSON.stringify(restored.comments)!==JSON.stringify(value.comments)||Object.keys(restored.nonces).length!==Object.keys(value.nonces).length)throw Error('Comment migration verification failed');
   }else{
    putRecord(f.kind,f.id,value);if(JSON.stringify(getRecord(f.kind,f.id))!==JSON.stringify(value))throw Error('Record migration verification failed: '+f.id);
   }
  }
  if(d.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok'||d.prepare('PRAGMA foreign_key_check').all().length)throw Error('SQLite integrity verification failed');
  setMetadata('json_import_v1','complete');setMetadata('schema_version','1');setMetadata('json_imported_at',new Date().toISOString());
  d.exec('COMMIT');console.info('SQLite JSON migration complete: '+files.length+' files; originals retained');
 }catch(e){d.exec('ROLLBACK');throw e}
 d.exec('PRAGMA wal_checkpoint(TRUNCATE)');
}
