import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('sensitive confirmation is session-bound and single-use',async()=>{
 const root=await mkdtemp(join(tmpdir(),'sw-p1-'));
 process.env.WATCH_DATA_DIR=root;
 try{
 const {newSession,confirmSensitiveAction,consumeSensitiveAction,revokeCredentialSessions,activeSession}=await import('./device-sessions.js');
 const req={headers:{}} as import('node:http').IncomingMessage;
 const a='u_'+'a'.repeat(40),b='u_'+'b'.repeat(40);
 const one=newSession(a,'passkey',req,Date.now()+60000,'key-a');
 const two=newSession(a,'passkey',req,Date.now()+60000,'key-b');
 assert.equal(consumeSensitiveAction(a,one.id),false);
 confirmSensitiveAction(a,one.id);
 assert.equal(consumeSensitiveAction(a,two.id),false);
 assert.equal(consumeSensitiveAction(b,one.id),false);
 assert.equal(consumeSensitiveAction(a,one.id),true);
 assert.equal(consumeSensitiveAction(a,one.id),false);
 revokeCredentialSessions(a,'key-a');
 assert.equal(activeSession(a,one.id),null);
 assert.ok(activeSession(a,two.id));
 }finally{await rm(root,{recursive:true,force:true})}
});
test('media is public only when referenced by its owning profile or publication',async()=>{
 const root=await mkdtemp(join(tmpdir(),'sw-media-'));
 const {openStorage,closeStorage,database}=await import('./sqlite-store.js');
 const {mediaPublished}=await import('./social-media.js');
 const owner='u_'+'a'.repeat(40),other='u_'+'b'.repeat(40);
 const path='/social/media/'+owner.slice(2)+'/'+'c'.repeat(64)+'.webp';
 const url=new URL(path,process.env.PUBLIC_URL||'http://localhost:3000').href;
 try{await openStorage(root);const d=database();
 assert.equal(mediaPublished(path),false);
 d.prepare('INSERT INTO profiles VALUES(?,?)').run(other,JSON.stringify({profile:{avatar:url}}));
 assert.equal(mediaPublished(path),false);
 d.prepare('INSERT INTO profiles VALUES(?,?)').run(owner,JSON.stringify({profile:{avatar:url}}));
 assert.equal(mediaPublished(path),true);
 d.prepare('UPDATE profiles SET data=? WHERE id=?').run(JSON.stringify({profile:{}}),owner);
 assert.equal(mediaPublished(path),false);
 }finally{closeStorage();await rm(root,{recursive:true,force:true})}
});
