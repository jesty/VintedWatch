import type {IncomingMessage,ServerResponse} from 'node:http';
import type {Identity} from '../../auth.js';
import {send,body} from '../../server/social-http.js';
import type {SocialMutate} from '../profiles/mutations.js';
import {load} from './repository.js';
import {socialStats,followersOf,followingOf} from './stats.js';
import {baseUrl,publicBase} from '../feed/public-urls.js';
import {clean,validMedia} from '../feed/parser.js';
export async function handleProfileGraph(req:IncomingMessage,res:ServerResponse,url:URL,path:string,method:string,identity:Identity,mutate:SocialMutate):Promise<boolean>{
 const id=identity.id;
  if(method==='GET'&&path==='stats'){send(res,200,socialStats(id));return true}
  if(method==='GET'&&/^profiles\/u_[a-f0-9]{40}\/stats$/.test(path)){const target=path.split('/')[1];send(res,200,{...socialStats(target),isFollowing:followingOf(id)?.has(target)||false,followsYou:followersOf(id)?.has(target)||false});return true}
  if(method==='GET'&&(path==='followers'||path==='following')){
   const ids=path==='followers'?followersOf(id):followingOf(id);
   const offset=Math.max(0,Number.parseInt(url.searchParams.get('offset')||'0',10)||0);
   const page=[...(ids||[])].slice(offset,offset+30);
   const profiles=await Promise.all(page.map(async target=>{const user=await load(target);return {id:target,name:user.profile.nick,avatar:user.profile.avatar,url:baseUrl(target),isFollowing:followingOf(id)?.has(target)||false}}));
   send(res,200,{profiles,total:ids?.size||0});return true;
  }
  if(method==='DELETE'&&/^follow\/u_[a-f0-9]{40}$/.test(path)){const target=path.slice(7);await mutate(id,identity,user=>{user.sources=user.sources.filter(source=>!(source.type==='user'&&source.url===baseUrl(target)))},false);send(res,200,{ok:true,stats:socialStats(id),targetStats:socialStats(target)});return true}
 return false;
}
export async function handleProfileUpdate(req:IncomingMessage,res:ServerResponse,url:URL,path:string,method:string,identity:Identity,mutate:SocialMutate):Promise<boolean>{
 const id=identity.id;
  if(method==='PUT'&&path==='profile'){
   const input=await body(req);
   if(input.avatar!==undefined&&input.avatar!==null&&input.avatar!==''){
    const avatar=validMedia(input.avatar);
    if(!avatar||new URL(avatar).origin!==publicBase().origin||!/^\/social\/media\/[a-f0-9]{40}\/[a-f0-9]{64}\.webp$/.test(new URL(avatar).pathname)||!new URL(avatar).pathname.startsWith('/social/media/'+id.slice(2)+'/'))throw Error('Invalid profile photo');
   }
   const profile=await mutate(id,identity,user=>{
    const nick=clean(input.nick,60);if(!nick)throw Error('Nickname is required');
    user.profile={nick,bio:clean(input.bio,500),displayName:clean(input.displayName,100)||nick,link:validMedia(input.link)||'',avatar:input.avatar===null?'':(validMedia(input.avatar)||user.profile.avatar||'')};
    return user.profile;
   });send(res,200,{profile});return true;
  }
 return false;
}
