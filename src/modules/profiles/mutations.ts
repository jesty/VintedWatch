import type {Identity} from '../../auth.js';
import type {SocialUser} from '../feed/types.js';
import {mutateSocial} from './repository.js';
import {syncEdges,targetIds} from './stats.js';
import {indexAds} from '../advertising/service.js';
export type SocialMutate=<T>(id:string,identity:Identity,fn:(x:SocialUser)=>Promise<T>|T,regeneratePublic?:boolean)=>Promise<T>;
export function mutate<T>(id:string,identity:Identity,fn:(x:SocialUser)=>Promise<T>|T,regeneratePublic=true):Promise<T>{
 return mutateSocial(id,identity,fn,regeneratePublic,(id,user)=>{syncEdges(id,targetIds(user));indexAds(id,user)});
}
