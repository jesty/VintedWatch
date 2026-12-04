export function peerTubeChannelFeed(raw:string):string|null{
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const match=/^\/video-channels\/([A-Za-z0-9_.-]+(?:@[A-Za-z0-9.-]+)?)(?:\/videos)?\/?$/.exec(decodeURIComponent(u.pathname));
  if(!match)return null;
  const feed=new URL('/feeds/videos.xml',u.origin);feed.searchParams.set('videoChannelName',match[1]);return feed.href;
 }catch{return null}
}
export function peerTubeFeed(raw:string):boolean{
 try{const u=new URL(raw);return u.protocol==='https:'&&/^\/feeds\/videos\.(?:xml|rss|rss2|atom|atom1)$/.test(u.pathname)&&(u.searchParams.has('videoChannelName')||u.searchParams.has('videoChannelId'))}catch{return false}
}
export function peerTubeEmbed(raw:string,article:string):string|null{
 if(!raw)return null;
 try{
  const page=new URL(article),u=new URL(raw,page);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.origin!==page.origin||!/^\/videos\/embed\/(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[A-Za-z0-9]{22})\/?$/i.test(u.pathname))return null;
  u.search='';u.hash='';return u.href;
 }catch{return null}
}
