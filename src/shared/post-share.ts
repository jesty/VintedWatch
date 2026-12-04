export type SharePost={title:string;url:string;image?:string|null};
export function shareUrl(value:string,origin?:string):string{
 try{const u=new URL(value,origin);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
}
export function shareText(post:SharePost){return [post.title.trim(),post.url].filter(Boolean).join('\n')}
export function shareDestinations(post:SharePost){
 const url=shareUrl(post.url),text=shareText({...post,url});
 const make=(base:string,params:Record<string,string>)=>base+'?'+new URLSearchParams(params).toString();
 return [
 {name:'Facebook',href:make('https://www.facebook.com/sharer/sharer.php',{u:url})},
 {name:'X',href:make('https://twitter.com/intent/tweet',{text:post.title.slice(0,200),url})},
 {name:'Bluesky',href:make('https://bsky.app/intent/compose',{text})},
 {name:'Mastodon',href:make('https://share.joinmastodon.org/',{text})}
 ];
}
