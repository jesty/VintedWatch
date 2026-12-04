import {publicationReference,type LinkPreview} from '../../link-preview.js';
import {origin} from '../../comment-federation.js';
import {load} from '../profiles/repository.js';
import {postItems} from './render.js';
import {baseUrl} from '../feed/public-urls.js';
export async function publicationPreview(target:string):Promise<LinkPreview>{
 const ref=publicationReference(target);
 if(!ref||ref.origin!==origin())throw Error('Invalid publication');
 const user=await load(ref.owner),item=postItems(ref.owner,user).find(p=>p.id===ref.id);
 if(!item)throw Error('Post not found');
 return {url:target,host:new URL(target).hostname,title:item.title,description:item.description.slice(0,500),image:item.mediaKind==='video'||item.mediaKind==='file'?'':item.image||'',quote:{author:user.profile.nick,authorUrl:baseUrl(ref.owner),avatar:user.profile.avatar||'',publishedAt:item.publishedAt,kind:item.type||'post',ageRating:item.ageRating,adv:item.adv,aiGenerated:item.aiGenerated}};
}
