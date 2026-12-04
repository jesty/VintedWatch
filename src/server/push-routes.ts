import type {IncomingMessage,ServerResponse} from 'node:http';
import type {Identity} from '../auth.js';
import {loadUser} from '../multi-store.js';
import {pushSourceKeys} from '../social.js';
import {pushSettings,setPushPreference,subscribePush,unsubscribePush,testPush} from '../web-push.js';
import {json,body} from './http.js';

// Caller must authenticate the selected profile and validate mutation origin first.
export async function handlePushRoutes(req:IncomingMessage,res:ServerResponse,url:URL,identity:Identity,principal:Identity|null,GUEST:boolean):Promise<boolean>{
   if(url.pathname.startsWith('/api/social/push')){
    if(GUEST||!principal||!principal.sessionId){json(res,403,{error:'Authenticated device required'});return true;}
    const path=url.pathname;
    if(path==='/api/social/push'&&req.method==='GET'){json(res,200,pushSettings(identity.id));return true;}
    if(path==='/api/social/push/preferences'&&req.method==='PUT'){const account=await loadUser(identity.id);const allowed=new Set([...await pushSourceKeys(identity.id),...account.subscriptions.map(s=>'watch:'+s.id)]);json(res,200,setPushPreference(identity.id,await body(req,16384),allowed));return true;}
    if(path==='/api/social/push/subscribe'&&req.method==='POST'){json(res,200,subscribePush(identity.id,principal,await body(req,16384)));return true;}
    if(path==='/api/social/push/test'&&req.method==='POST'){const input=await body(req,16384);const result=await testPush(identity.id,principal,input.endpoint);json(res,result.ok?200:409,result);return true;}
    if(path==='/api/social/push/unsubscribe'&&req.method==='POST'){const input=await body(req,16384);json(res,200,unsubscribePush(principal,input.endpoint));return true;}
    json(res,405,{error:'Invalid push request'});return true;}
 return false;
}
