import React,{useEffect,useState} from 'react';

type Preview={url:string;title:string;description:string;image:string;host:string};
const youtubeEmbed=(raw:string):string|null=>{
 try{
  const url=new URL(raw);
  if(!['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(url.hostname))return null;
  let id=url.hostname==='youtu.be'?url.pathname.split('/')[1]:url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{11})/)?.[1];
  if(!id||!/^[a-zA-Z0-9_-]{11}$/.test(id))return null;
  return 'https://www.youtube.com/embed/'+id;
 }catch{return null}
};
export default function LinkPreview({url,t}:{url:string;t:(s:string)=>string}){
 const [preview,setPreview]=useState<Preview|null>(null);
 const [failed,setFailed]=useState(false);
 const embed=youtubeEmbed(url);
 useEffect(()=>{
  let active=true;setPreview(null);setFailed(false);
  try{
   const parsed=new URL(url);
   if(!['https:','http:'].includes(parsed.protocol))return;
  }catch{return}
  const controller=new AbortController();
  const delay=setTimeout(()=>{
   void fetch('/api/social/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url}),signal:controller.signal})
    .then(async r=>{if(!r.ok)throw Error('preview unavailable');return await r.json() as Preview})
    .then(data=>{if(active)setPreview(data)})
    .catch(()=>{if(active)setFailed(true)});
  },250);
  return ()=>{active=false;clearTimeout(delay);controller.abort()};
 },[url]);
 if(!url)return null;
 try{const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol))return null}catch{return null}
 return <div className="sw-link-preview">
  {embed&&<iframe className="sw-link-embed" src={embed} title={t('Embedded video')} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/>}
  <a className="sw-link-card" href={url} target="_blank" rel="noopener noreferrer">
   {preview?.image&&<img src={preview.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display='none'}}/>}
   <span className="sw-link-card-body"><small>{preview?.host||new URL(url).hostname}</small><strong>{preview?.title||t('Open shared link')}</strong>{preview?.description&&<span>{preview.description}</span>}</span>
  </a>
  {failed&&!embed&&<small className="sw-link-preview-fallback">{t('Preview unavailable; the link will still work.')}</small>}
 </div>;
}
