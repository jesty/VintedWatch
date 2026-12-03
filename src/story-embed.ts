import {peerTubeEmbed} from './peertube.js';
export function youtubeEmbed(raw:string):string|null{
 try{
  const u=new URL(raw);
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||!['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(u.hostname))return null;
  const id=u.hostname==='youtu.be'?u.pathname.split('/')[1]:u.pathname==='/watch'?u.searchParams.get('v'):/^\/(?:shorts|live)\/([a-zA-Z0-9_-]{11})\/?$/.exec(u.pathname)?.[1];
  return id&&/^[a-zA-Z0-9_-]{11}$/.test(id)?'https://www.youtube.com/embed/'+id:null;
 }catch{return null}
}
export function storyEmbed(link:string,externalUrl?:string,embedUrl?:string):{kind:'youtube'|'peertube';url:string;source:string}|null{
 for(const source of [link,externalUrl]){if(!source)continue;const url=youtubeEmbed(source);if(url)return {kind:'youtube',url,source}}
 const url=embedUrl&&peerTubeEmbed(embedUrl,link);return url?{kind:'peertube',url,source:link}:null;
}
