import {Messages,MessageIcon,useMessageStatus,ShareToChat} from './messages';
import StoryPlayer from './story-player';
import {storyEmbed} from '../src/shared/story-embed';
import {PushControls,type PushSettings} from './push-settings';
import {ReactionButton,Notifications} from './interactions';
import {peerTubeEmbed} from '../src/shared/peertube';
import React,{useEffect,useState,useMemo,useCallback,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import PhotoEditor from './photo-editor';
import {ReadArticle} from './auto-read';
import {CommentsPanel,CommentButton,PublicationMenu,type CommentTarget} from './comments';
import {commentPolicy,type CommentPolicy} from '../src/shared/comment-policy';
import {storyItems,timelineItems,profilePublications} from '../src/shared/publication-placement';
import {Gallery,GalleryDraft,StoryArt,StoryComposer,storyVideoDuration} from './publication-editor';
import {defaultStoryDesign,MAX_POST_IMAGES,storyVideoProgress,type StoryDesign} from '../src/shared/publication-design';
import {ProfileQr,QrScanner} from './qr-tools';
import LinkPreview from './link-preview';
import Devices from './devices';
import SystemHealth from './system-health';
import type {Bookmark} from '../src/bookmarks';
import FamilySettings from './family-settings';
import Blacklist,{blacklistRequest} from './blacklist';
import {classifyFollowLink,isExplicitFeedLink} from '../src/shared/share';
import {shareUrl,shareText,shareDestinations,type SharePost} from '../src/shared/post-share';
import {defaultAlgorithm,normalizeAlgorithm,rankFeed,readKey,type FeedAlgorithm,type Priority} from '../src/shared/feed-algorithm';

type AdProvider={id:string;name:string}&({type:'adsense';publisherId:string;slotId:string}|{type:'affiliate';url:string;bannerText:string});
type AgeRating=13|16|18;
type Entry={reactionsUrl?:string;embedUrl?:string;ageRating?:AgeRating;aiGenerated?:boolean;adProvider?:AdProvider;adv?:boolean;commentsUrl?:string;commentCount?:number;commentFeed?:string;commentPolicy?:CommentPolicy;images?:string[];storyDesign?:StoryDesign;slides?:Entry[];id:string;title:string;description:string;image:string|null;link:string;externalUrl?:string;publishedAt:string;author?:string;type?:'post'|'story';mediaKind?:'image'|'video'|'file'};
type Feed={ownsfera?:boolean;authorProfile?:{nick:string;displayName:string;link:string;avatar?:string;followers:number;following:number};watchId?:string;checkedAt?:string;expires?:number;slug:string;name:string;handle:string;bio:string;url:string;type:'rss'|'user'|'bluesky'|'auction';items:Entry[];avatar?:string;error?:string};
type Post={ageRating?:AgeRating;aiGenerated?:boolean;adProviderId?:string;adv?:boolean;commentPolicy?:CommentPolicy;images?:string[];storyDesign?:StoryDesign;id:string;type:'post'|'story';title:string;text:string;image:string|null;link:string|null;mediaKind?:'image'|'video'|'file';createdAt:string};
type Profile={nick:string;bio:string;link:string;displayName:string;avatar?:string};
type Source={ownsfera?:boolean;slug:string;name:string;url:string;bio:string;handle:string;type:'rss'|'user'|'bluesky'};
type FollowedWatch={id:string;name:string;url:string;lastChecked?:string;estimatedNextFetchMinutes:number|null;error?:string};
async function watchApi<T=unknown>(path:string,method='GET',body?:unknown):Promise<T>{const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json','X-SecondWatch-Profile':window.__VW_ACCOUNT_ID__||''},body:body===undefined?undefined:JSON.stringify(body)});const value=await res.json();if(!res.ok)throw Error(value.error||'Request failed');return value as T;}
const interestOptions:{value:Priority;symbol:string;label:string}[]=[{value:'high',symbol:'↑',label:'High interest'},{value:'normal',symbol:'＝',label:'Medium interest'},{value:'low',symbol:'↓',label:'Low interest'}];
function InterestPicker({value,name,disabled,onChange}:{value:Priority;name:string;disabled:boolean;onChange:(value:Priority)=>void}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const selected=interestOptions.find(option=>option.value===value)||interestOptions[1];
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('pointerdown',outside);return ()=>document.removeEventListener('pointerdown',outside)},[open]);
 useEffect(()=>{if(disabled)setOpen(false)},[disabled]);
 return <div className="sw-interest-picker" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOpen(false)}} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();setOpen(false);trigger.current?.focus()}}}>
 <button ref={trigger} type="button" className="sw-interest-trigger" aria-label={t(selected.label)+' · '+name} title={t(selected.label)} aria-expanded={open} disabled={disabled} onClick={()=>setOpen(!open)}>{selected.symbol}</button>
 {open&&<div className="sw-interest-menu" role="group" aria-label={t('Priority')}>{interestOptions.map(option=><button key={option.value} type="button" aria-pressed={option.value===value} disabled={disabled} onClick={()=>{setOpen(false);trigger.current?.focus();if(option.value!==value)onChange(option.value)}}><span aria-hidden="true">{option.symbol}</span> {t(option.label)}{option.value===value&&<span className="sw-interest-check" aria-hidden="true">✓</span>}</button>)}</div>}
 </div>
}
function NotificationBell({enabled,name,disabled,onToggle}:{enabled:boolean;name:string;disabled:boolean;onToggle:()=>void}){return <button type="button" className={'sw-followed-bell'+(enabled?' is-active':'')} aria-pressed={!!enabled} aria-label={t('Notifications')+' · '+name} title={t('Notifications')} disabled={disabled} onClick={onToggle}><svg width="20" height="20" viewBox="0 0 24 24" fill={enabled?'currentColor':'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>{!enabled&&<path d="m3 3 18 18"/>}</svg></button>}
function FollowedList({heading,searchLabel,empty,rows,working,onEdit,onRemove,onPriority,renderBookmark,onBlacklist,onNotify}:{heading:string;searchLabel:string;empty:string;rows:{id:string;name:string;url:string;local?:boolean;extra?:string;last?:string;next?:string;error?:string;priority?:Priority;notify?:boolean}[];working:boolean;onEdit:(id:string,name:string)=>void;onRemove:(id:string)=>void;onPriority:(id:string,value:Priority)=>void;onBlacklist?:(url:string)=>void;onNotify?:(id:string,enabled:boolean)=>void;renderBookmark?:(row:{id:string;name:string;url:string})=>React.ReactNode}){
 const [query,setQuery]=useState('');const [errorsOnly,setErrorsOnly]=useState(false);const [editing,setEditing]=useState<string|null>(null);const [name,setName]=useState('');
 const errorCount=rows.filter(row=>row.error).length;
 const filtered=rows.filter(row=>(!errorsOnly||!errorCount||row.error)&&[row.name,row.url,row.extra,row.error].some(v=>v?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))).sort((a,b)=>Number(Boolean(b.error))-Number(Boolean(a.error)));
 return <div className="sw-card sw-followed-list"><div className="sw-followed-heading"><h2>{t(heading)}</h2></div><label className="sw-followed-search"><span className="sw-followed-search-label">{t(searchLabel)}</span><span className="sw-followed-search-field"><svg aria-hidden="true" focusable="false" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Search by name or URL')} autoComplete="off"/></span></label>{errorCount>0&&<label className="sw-followed-error-filter"><input type="checkbox" checked={errorsOnly} onChange={e=>setErrorsOnly(e.target.checked)}/>{t('Show errors only')} ({errorCount})</label>}{!rows.length&&<p>{t(empty)}</p>}{!!rows.length&&!filtered.length&&<p role="status">{t('No matching results')}</p>}{filtered.map(row=><div className={"sw-source sw-followed-row"+(row.error?" sw-followed-has-error":"")} key={row.id}><div className="sw-followed-title"><b className="sw-followed-name">{row.name}</b>{row.local&&<span className="sw-local-server" title={t('Same server')} aria-label={t('Same server')} role="img"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h.01M7 17h.01"/></svg></span>}</div><div className="sw-followed-info"><small>{/^https?:\/\//i.test(row.url)?<a href={localPublicProfile(row.url)?profilePath(row.url):row.url} target={localPublicProfile(row.url)?undefined:"_blank"} rel={localPublicProfile(row.url)?undefined:"noopener noreferrer"} title={t('Open')+' '+row.url}>{row.url} ↗</a>:row.url}</small><small>{t('Last fetch')}: {row.last?date(row.last):t('Not checked yet')}</small><small>{t('Estimated next fetch')}: {row.next||t('Not scheduled yet')}</small>{row.error&&<div className="sw-followed-error" role="status"><strong>⚠ {t('Update failed')}</strong><small>{row.error}</small></div>}{editing===row.id&&<form className="sw-followed-edit" onSubmit={e=>{e.preventDefault();onEdit(row.id,name.trim());setEditing(null)}}><input aria-label={t('Name')} value={name} onChange={e=>setName(e.target.value)} required maxLength={heading==='Followed searches'?80:100}/><button type="submit" disabled={working||!name.trim()}>{t('Save')}</button><button type="button" onClick={()=>setEditing(null)}>{t('Cancel')}</button></form>}</div><div className="sw-followed-actions">{renderBookmark?.(row)}<InterestPicker value={row.priority||'normal'} name={row.name} disabled={working} onChange={value=>onPriority(row.id,value)}/>{onNotify&&<NotificationBell enabled={!!row.notify} name={row.name} disabled={working} onToggle={()=>onNotify(row.id,!row.notify)}/>} {onBlacklist&&/^https?:\/\//i.test(row.url)&&<button type="button" className="sw-followed-block" disabled={working} title={t('Add to blacklist')} aria-label={t('Add to blacklist')+' · '+row.name} onClick={()=>{if(window.confirm(t('Add this URL to the blacklist?')+'\n'+row.url))onBlacklist(row.url)}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/></svg></button>}<button className="sw-followed-edit-button" type="button" disabled={working} onClick={()=>{setEditing(row.id);setName(row.name)}}>{t('Edit')}</button><button type="button" disabled={working} onClick={()=>{if(window.confirm(t('Remove')+' '+row.name+'?'))onRemove(row.id)}}>{t('Remove')}</button></div></div>)}</div>;
}
type AdSenseSettings={enabled:boolean;hostPublisherId:string;privacyUrl:string;googleCmpPublished:boolean;platformApproved:boolean};
type TimelinePage={cursor:string|null;token:string;total:number};
type SocialState={updateKeys?:{key:string;at:string}[];notificationUnread?:number;timelinePage?:TimelinePage;canManageAds?:boolean;profileAdProviderId?:string|null;adProviders?:AdProvider[];adsEnabled?:boolean;stats?:Stats;commentPolicy?:CommentPolicy;profile:Profile;posts:Post[];sources:Source[];seen:string[];read?:string[];algorithm?:FeedAlgorithm;publicUrl:string;feeds:Feed[];timeline:{feedSlug:string;item:Entry}[]};
declare global {interface Window{SW_I18N?:{t:(x:string)=>string;lang:string;date:(x:string)=>string;translateDOM:()=>void};__VW_ACCOUNT_ID__?:string;__VW_PRINCIPAL_ID__?:string;__VW_GUEST_MODE__?:boolean;__VW_RESTRICTED__?:boolean;__VW_DEMO__?:boolean;__VW_DEMO_EXPIRES__?:number}}
const t=(v:string)=>window.SW_I18N?.t(v)||v;
const date=(v:string)=>window.SW_I18N?.date(v)||new Date(v).toLocaleString();
const route=()=>window.location.pathname;
const profilePath=(path:string)=>{const u=new URL(path,location.origin);if(window.__VW_ACCOUNT_ID__&&window.__VW_ACCOUNT_ID__!==window.__VW_PRINCIPAL_ID__)u.searchParams.set('profile',window.__VW_ACCOUNT_ID__);return u.pathname+u.search};
const privateImage=(src:string)=>src.startsWith('/api/images/')?profilePath(src):src;
const feedFromPath=(p:string)=>/^\/social\/f\/([a-z0-9-]{1,100})$/.exec(p)?.[1]||null;
const api=async<T=any>(path:string,method='GET',body?:unknown):Promise<T>=>{
 const res=await fetch('/api/social/'+path,{method,headers:{'Content-Type':'application/json','X-SecondWatch-Profile':window.__VW_ACCOUNT_ID__||''},body:body===undefined?undefined:JSON.stringify(body)});
 const value=await res.json();
 if(!res.ok)throw Error(value.error||'Request failed');
 return value as T;
};
/** Resize full-resolution camera photos before uploading them. The 15 MB limit is applied after compression. */
async function preparePhoto(file:File):Promise<File>{
 if(!file.type.startsWith('image/'))return file;
 let bitmap:ImageBitmap;
 // Decode close to upload resolution on Chrome/Android to avoid huge camera bitmaps.
 // Older browsers may not support resize options; the canvas still scales down safely.
 try{bitmap=await createImageBitmap(file,{resizeWidth:2048,resizeQuality:'high'})}
 catch{bitmap=await createImageBitmap(file)}
 try{
  if(!bitmap.width||!bitmap.height)throw Error('Invalid image dimensions');
  const ratio=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
  const targetW=Math.max(1,Math.round(bitmap.width*ratio));
  const targetH=Math.max(1,Math.round(bitmap.height*ratio));
  const canvas=document.createElement('canvas');
  canvas.width=targetW;canvas.height=targetH;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('Canvas is unavailable');
  ctx.drawImage(bitmap,0,0,targetW,targetH);
  const data=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image encoding failed')),'image/jpeg',0.82));
  return new File([data],(file.name.replace(/\.[^.]*$/,'')||'photo')+'.jpg',{type:'image/jpeg',lastModified:Date.now()});
 }finally{bitmap.close()}
}
const uploadError=(message:string):string=>{
 if(/Input image exceeds pixel limit|pixel limit|image too large|invalid image dimensions|Photo resolution exceeds/i.test(message))
  return t('This photo has an unusually high resolution. Please try taking it again or choosing a smaller image.');
 if(/exceeds 15 MB|exceeds size limit/i.test(message))return t('Photo or video exceeds 15 MB. Choose a smaller file.');
 if(/unsupported media type|invalid video data/i.test(message))return t('This photo or video format is not supported.');
 if(/image encoding failed|canvas is unavailable|could not be processed/i.test(message))return t('The photo could not be processed. Please choose another one.');
 return message;
};
function sourceInitials(name:string):string{
 const words=name.match(/[\p{L}\p{N}]+/gu)||[];
 return (words.length>1?words.slice(0,2).map(word=>Array.from(word)[0]).join(''):Array.from(words[0]||'').slice(0,2).join('')).toLocaleUpperCase()||'?';
}
function PeerTubePlayer({url,link}:{url:string;link:string}){const [playing,setPlaying]=useState(false);const safe=peerTubeEmbed(url,link);if(!safe||new URL(safe).origin===location.origin)return null;return <div className="sw-link-preview">{playing?<iframe className="sw-link-embed" src={safe} title={t('Embedded video')} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation" allow="fullscreen; encrypted-media; picture-in-picture" allowFullScreen/>:<button type="button" className="sw-secondary" onClick={()=>setPlaying(true)}>▶ {t('Play video')}</button>}</div>}
function Img({src,alt,wide=false,fallback,blankOnError=false}:{src?:string|null;alt:string;wide?:boolean;fallback?:string;blankOnError?:boolean}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[src]);
 return src&&!failed?<img className={wide?'sw-image wide':'sw-image'} src={privateImage(src)} alt={alt} loading="lazy" onError={()=>setFailed(true)}/>:blankOnError?null:<div className={(wide?'sw-image missing wide':'sw-image missing')+(fallback?' sw-source-initials':'')} aria-label={alt}>{fallback||'▧'}</div>;
}
function AuctionCarousel({item,onShare,renderBookmark}:{item:Entry;onShare:(item:Entry)=>void;renderBookmark:(item:Entry)=>React.ReactNode}){
 const slides=item.slides||[item];
 const rail=useRef<HTMLDivElement>(null);
 const [index,setIndex]=useState(0);
 const move=(n:number)=>{const el=rail.current;if(el)el.scrollTo({left:el.clientWidth*n,behavior:'smooth'})};
 return <div className="sw-auction-carousel"><div className="sw-auction-rail" ref={rail} onScroll={e=>{const el=e.currentTarget;setIndex(Math.max(0,Math.min(slides.length-1,Math.round(el.scrollLeft/(el.clientWidth||1)))))}}>{slides.map(slide=><div className="sw-auction-slide" key={slide.id}>{slide.image&&<a href={slide.link} target="_blank" rel="noreferrer"><Img src={slide.image} alt={slide.title} wide/></a>}<div className="sw-entry-body"><h2>{slide.title}</h2><p>{slide.description}</p><div className="sw-entry-foot"><a href={slide.link} target="_blank" rel="noreferrer">{t('Read more')} ↗</a><ShareButton onClick={()=>onShare(slide)}/>{renderBookmark(slide)}</div></div></div>)}</div>{slides.length>1&&<div className="sw-auction-controls"><button type="button" disabled={index===0} onClick={()=>move(index-1)} aria-label={t('Previous')}>‹</button><span aria-live="polite">{index+1} / {slides.length}</span><button type="button" disabled={index===slides.length-1} onClick={()=>move(index+1)} aria-label={t('Next')}>›</button></div>}</div>;
}
function AdvBadge(){return <span className="sw-adv-badge" aria-label="Advertising">ADV</span>}
function AiBadge(){return <span className="sw-adv-badge sw-ai-badge">AI Generated</span>}
function AgeBadge({age}:{age:AgeRating}){return <span className="sw-adv-badge sw-age-badge" aria-label={t('Minimum age')+' '+age}>{age}+</span>}
function AdvMedia({adv,ai,age,visual,children}:{adv?:boolean;ai?:boolean;age?:AgeRating;visual:boolean;children:React.ReactNode}){return adv||ai||age?<div className={visual?'sw-adv-media':'sw-adv-text'}>{children}{adv&&<AdvBadge/>}{ai&&<AiBadge/>}{age&&<AgeBadge age={age}/>}</div>:<>{children}</>}
function StoryScreen({feeds,feedStart,close,markSeen,openFeed,openPublication,commentsOpen,renderComments,renderMenu,publicMode=false}:{feeds:Feed[];feedStart:number;close:()=>void;markSeen:(v:string[])=>void;openFeed:(s:string)=>void;openPublication:(path:string)=>void;commentsOpen:boolean;renderComments:(feed:Feed,item:Entry,onOpen:(v:boolean)=>void)=>React.ReactNode;renderMenu:(id:string,onOpen:(v:boolean)=>void)=>React.ReactNode;publicMode?:boolean}){
 const [f,setF]=useState(feedStart),[i,setI]=useState(0),[progress,setProgress]=useState(0);
 const feed=feeds[f],story=feed?.items[i];
 const hasVideo=story?.mediaKind==='video'||/\.(mp4|webm)(?:\?|$)/i.test(story?.image||'');
 const candidate=story&&!hasVideo?storyEmbed(story.link,story.externalUrl,story.embedUrl):null;
 const embedded=candidate&&new URL(candidate.url).origin!==location.origin?candidate:null;
 const moving=hasVideo&&!embedded;
 const [muted,setMuted]=useState(true);
 const audioCommand=useRef<((muted:boolean)=>void)|null>(null);
 const [menuOpen,setMenuOpen]=useState(false);const paused=menuOpen||commentsOpen;const stage=useRef<HTMLDivElement>(null);
 const toggleAudio=()=>{const value=!muted;const video=stage.current?.querySelector('video');if(video){video.muted=value;if(!paused&&video.paused)void video.play().catch(()=>{video.muted=true;setMuted(true)})}else audioCommand.current?.(value);setMuted(value)};
 const advancing=useRef(false);
 const swipeStart=useRef<{x:number;y:number;id:number;locked:boolean}|null>(null);
 const suppressClick=useRef(0);
 const [swipe,setSwipe]=useState(0);
 const gesturePaused=swipe>0;
 const threshold=()=>Math.min(120,Math.max(65,(stage.current?.clientWidth||320)*0.28));
 const cancelSwipe=()=>{if(swipeStart.current?.locked)suppressClick.current=Date.now()+450;swipeStart.current=null;setSwipe(0)};
 const skipFeed=()=>{
  if(!feed||paused||advancing.current)return;
  advancing.current=true;
  markSeen(feed.items.map(item=>feed.slug+':'+item.id));
  setProgress(0);
  if(f<feeds.length-1){setF(f+1);setI(0)}else close();
 };
 const onSwipeStart=(e:React.TouchEvent<HTMLDivElement>)=>{
  cancelSwipe();
  if(paused||e.touches.length!==1)return;
  const target=e.target as Element;
  if(target.closest('a,button,input,textarea,select')&&!target.closest('.sw-story-navigation'))return;
  const touch=e.touches[0];swipeStart.current={x:touch.clientX,y:touch.clientY,id:touch.identifier,locked:false};
 };
 const onSwipeMove=(e:React.TouchEvent<HTMLDivElement>)=>{
  const start=swipeStart.current;if(!start)return;
  if(paused||e.touches.length!==1){cancelSwipe();return}
  const touch=Array.from(e.touches).find(t=>t.identifier===start.id);if(!touch){cancelSwipe();return}
  const dx=touch.clientX-start.x,dy=touch.clientY-start.y;
  if(!start.locked){
   if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){cancelSwipe();return}
   if(dx<8||dx<Math.abs(dy)*1.5)return;
   start.locked=true;
  }
  setSwipe(Math.max(0,Math.min(dx/threshold(),1)));
 };
 const onSwipeEnd=(e:React.TouchEvent<HTMLDivElement>)=>{
  const start=swipeStart.current;cancelSwipe();
  if(!start||paused||!start.locked)return;
  const touch=Array.from(e.changedTouches).find(t=>t.identifier===start.id);if(!touch)return;
  const dx=touch.clientX-start.x,dy=touch.clientY-start.y;
  if(dx>=threshold()&&dx>Math.abs(dy)*1.5)skipFeed();
 };
 useEffect(()=>{advancing.current=false},[f,i]);
 const next=useCallback(()=>{
  if(!feed||advancing.current||paused||swipeStart.current?.locked)return;
  advancing.current=true;
  if(story)markSeen([feed.slug+':'+story.id]);
  setProgress(0);
  if(i<feed.items.length-1)setI(i+1);
  else if(f<feeds.length-1){setF(f+1);setI(0)}
  else close();
 },[feed,story,i,f,feeds,close,markSeen,paused]);
 const prev=()=>{if(paused)return;setProgress(0);if(i>0)setI(i-1);else if(f>0){setF(f-1);setI(feeds[f-1].items.length-1)}};
 useEffect(()=>{setProgress(0)},[f,i]);
 useEffect(()=>{if(moving||paused||gesturePaused)return;let last=performance.now();const tick=setInterval(()=>{const now=performance.now();const delta=(now-last)/6500;last=now;setProgress(p=>Math.min(p+delta,1))},80);return ()=>clearInterval(tick)},[f,i,moving,paused,gesturePaused]);
 useEffect(()=>{const video=stage.current?.querySelector('video');if(video){if(paused||gesturePaused)video.pause();else void video.play().catch(()=>{})}},[f,i,paused,gesturePaused]);
 useEffect(()=>{if(!moving&&!paused&&!gesturePaused&&progress>=1)next()},[progress,next,moving,paused,gesturePaused]);
 const onVideoTime=(video:HTMLVideoElement)=>setProgress(storyVideoProgress(video.currentTime,video.duration));
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(paused)return;if(e.key==='Escape')close();if(e.key==='ArrowRight')next();if(e.key==='ArrowLeft')prev()};window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key)},[close,next,paused]);
 if(!feed||!story)return null;
 return <div className="sw-story-overlay" role="dialog" aria-modal="true" aria-label={t('Story viewer')}>
  <div className={"sw-story-view"+(embedded?" sw-story-embedded":"")} ref={stage} style={{touchAction:'pan-y'}} onTouchStart={onSwipeStart} onTouchMove={onSwipeMove} onTouchEnd={onSwipeEnd} onTouchCancel={cancelSwipe} onClickCapture={e=>{if(Date.now()<suppressClick.current){e.preventDefault();e.stopPropagation()}}}>
   {embedded?<StoryPlayer key={feed.slug+':'+story.id} embed={embedded} paused={paused||gesturePaused} muted={muted} audioCommand={audioCommand} onEnded={next} t={t}/>:story.storyDesign?<StoryArt key={feed.slug+':'+story.id} design={story.storyDesign} src={story.image} video={hasVideo} play muted={muted} onEnded={next} onVideoTime={onVideoTime}/>:hasVideo?<video key={feed.slug+':'+story.id} className="sw-story-video" src={story.image||''} muted={muted} autoPlay playsInline onEnded={next} onTimeUpdate={ev=>onVideoTime(ev.currentTarget)} onLoadedMetadata={ev=>onVideoTime(ev.currentTarget)}/>:<Img src={story.mediaKind==='file'?null:story.image} alt={story.title} blankOnError wide/>}
   <div className="sw-story-shade"/>{story.adv&&<span className="sw-story-adv"><AdvBadge/></span>}{story.aiGenerated&&<span className="sw-story-ai"><AiBadge/></span>}{story.ageRating&&<span className="sw-story-age"><AgeBadge age={story.ageRating}/></span>}
   <div className="sw-story-bars">{feed.items.map((x,n)=><span key={x.id}><b style={{width:n<i?'100%':n===i?(progress*100)+'%':'0%'}}/></span>)}</div>
   <div className="sw-story-top"><button className="sw-story-author" onClick={()=>{openFeed(feed.slug);close()}}>{feed.name}</button>{(hasVideo||embedded)&&<button type="button" className="sw-story-sound" aria-label={t(muted?'Enable story sound':'Disable story sound')} title={t(muted?'Enable story sound':'Disable story sound')} aria-pressed={!muted} onClick={toggleAudio}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/>{muted?<path d="m16 9 6 6m0-6-6 6"/>:<><path d="M15 9a4 4 0 0 1 0 6"/><path d="M18 5a9 9 0 0 1 0 14"/></>}</svg></button>}{feed.slug==='me'&&renderMenu(story.id,setMenuOpen)}<button className="sw-story-close" onClick={close} aria-label={t('Close')}>✕</button></div>
   {feed.items.length>3&&f<feeds.length-1&&!paused&&!gesturePaused&&<div className="sw-story-skip-hint"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg><span>{t('Swipe right to skip all stories and go to the next source')}</span></div>}
   <div className="sw-story-content"><div className="sw-story-copy"><h2>{story.storyDesign?(story.description?story.title:''):story.title}</h2><p>{story.description}</p>{story.externalUrl&&!embedded&&(publicMode?<a href={story.externalUrl} target="_blank" rel="noopener noreferrer">{t('Shared link')} ↗</a>:<LinkPreview key={story.externalUrl} url={story.externalUrl} t={t} compact onOpen={openPublication}/>)}</div><div className="sw-story-actions">{story.link&&<a href={embedded?.source||(publicMode?story.link:publicationDetailPath(story.link)||story.link)} rel="noreferrer" target={publicMode||!embedded&&publicationDetailPath(story.link)?undefined:'_blank'} onClick={e=>{const path=publicMode||embedded?null:publicationDetailPath(story.link);if(path){e.preventDefault();openPublication(path)}}}>{t(embedded?'Open original video':'Open article')} ↗</a>}{renderComments(feed,story,setMenuOpen)}</div></div>
   {swipe>0&&<div className={'sw-story-skip-feedback'+(swipe>=1?' ready':'')} role="status"><div className="sw-story-skip-icon"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 5 10 7-10 7V5ZM19 5v14"/></svg></div><strong>{t('Skip all stories from this source')}</strong><span>{feed.name}</span><small>{t(swipe>=1?'Release to skip':'Keep swiping right')}</small><div className="sw-story-skip-track"><b style={{width:swipe*100+'%'}}/></div></div>}
   <div className="sw-story-navigation"><button type="button" className="sw-story-left" aria-label={t('Previous')} onClick={prev}><span aria-hidden="true">‹</span></button><button type="button" className="sw-story-right" aria-label={t('Next')} onClick={next}><span aria-hidden="true">›</span></button></div>
  </div>
 </div>;
}
function StoryStrip({feeds,onStory,onFeed}:{feeds:Feed[];onStory:(feed:Feed,index:number)=>void;onFeed:(slug:string)=>void}){
 return <div className="sw-stories">{feeds.map((f,i)=><div className="sw-story" key={f.slug}><button type="button" onClick={()=>onStory(f,i)} aria-label={t('Stories of')+' '+f.name}><span className="sw-story-ring"><Img src={f.items[0]?.mediaKind==='file'||f.items[0]?.mediaKind==='video'||f.items[0]?.ageRating?null:f.items[0]?.image} alt={f.name} fallback={sourceInitials(f.name)}/></span></button><button type="button" className="sw-story-label" onClick={()=>onFeed(f.slug)}>{f.name}</button></div>)}</div>
}
function PublicStories({feed}:{feed:Feed}){
 const [open,setOpen]=useState(false);const opened=useRef(false);
 const close=useCallback(()=>{if(opened.current){opened.current=false;if(history.state?.swPublicStory)history.back()}setOpen(false)},[]);
 useEffect(()=>{const pop=()=>{opened.current=Boolean(history.state?.swPublicStory);setOpen(opened.current)};window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop)},[]);
 useEffect(()=>{if(!open)return;const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old}},[open]);
 const show=()=>{if(opened.current)return;history.pushState({...history.state,swPublicStory:true},'',location.href);opened.current=true;setOpen(true)};
 return <><StoryStrip feeds={[feed]} onStory={show} onFeed={show}/>{open&&<StoryScreen publicMode feeds={[feed]} feedStart={0} close={close} markSeen={()=>{}} openFeed={()=>{}} openPublication={path=>location.assign(path)} commentsOpen={false} renderComments={()=>null} renderMenu={()=>null}/>}</>
}
function ShareButton({onClick}:{onClick:()=>void}){
 return <button type="button" className="sw-share-button" onClick={onClick} aria-label={t('Share')}><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/></svg>{t('Share')}</button>
}
function ShareDialog({post,close,onCreate,onChat}:{post:SharePost;close:()=>void;onCreate:(kind:'post'|'story')=>void;onChat?:()=>void}){
 const [copied,setCopied]=useState(false),[showAll,setShowAll]=useState(false),[sharing,setSharing]=useState(false);
 const seeAll=async()=>{if(sharing)return;if(typeof navigator.share==='function'){setSharing(true);try{await navigator.share({title:post.title,text:post.title,url:post.url});close();return}catch(e){if((e as Error).name==='AbortError')return}finally{setSharing(false)}}setShowAll(true)};
 const textBox=useRef<HTMLTextAreaElement>(null);
 const dialog=useRef<HTMLDivElement>(null);
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.focus();return ()=>previous?.focus()},[]);
 const copy=async()=>{try{await navigator.clipboard.writeText(shareText(post));setCopied(true)}catch{textBox.current?.focus();textBox.current?.select();try{setCopied(document.execCommand('copy'))}catch{}}};
 return <div className="sw-create-overlay sw-share-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
  <div ref={dialog} tabIndex={-1} className="sw-create-dialog sw-share-dialog" role="dialog" aria-modal="true" aria-labelledby="sw-share-title" onKeyDown={e=>{if(e.key==='Escape')close();if(e.key==='Tab'){const elements=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button,a[href],textarea')||[]);if(e.shiftKey&&document.activeElement===elements[0]){e.preventDefault();elements.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===elements.at(-1)){e.preventDefault();elements[0]?.focus()}}}}>
   <div className="sw-row-between"><h2 id="sw-share-title">{t('Share post')}</h2><button className="sw-create-close" onClick={close} aria-label={t('Close')}>✕</button></div>
   <p className="sw-share-title">{post.title}</p>
   {!showAll?<div className="sw-share-choices">
    {onChat&&<button type="button" className="sw-create-option" onClick={onChat}><span className="sw-create-option-icon"><MessageIcon/></span><strong>{t('Send in chat')}</strong></button>}
    <button type="button" className="sw-create-option" onClick={()=>onCreate('post')}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 3l5 5M10 14l-1 1 1-5L18 2l4 4-8 8z"/></svg></span><strong>{t('Create a post')}</strong></button>
    <button type="button" className="sw-create-option" onClick={()=>onCreate('story')}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="3"/><path d="M8 5h8M8 19h8"/><circle cx="12" cy="11" r="2"/></svg></span><strong>{t('Create a story')}</strong></button>
    <button type="button" className="sw-create-option" disabled={sharing} onClick={()=>void seeAll()}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/></svg></span><strong>{t('See all')}</strong></button>
   </div>:<>
   <button type="button" className="sw-secondary" onClick={()=>setShowAll(false)}>{t('Back')}</button>
   <div className="sw-share-destinations">
    {shareDestinations(post).map(d=><a key={d.name} href={d.href} target="_blank" rel="noopener noreferrer">{d.name} ↗</a>)}
   </div>
   <label className="sw-share-copy-label">{t('Text and link')}<textarea ref={textBox} readOnly rows={3} value={shareText(post)}/></label>
   <button type="button" className="sw-secondary" onClick={()=>void copy()}>{t('Copy text and link')}</button>
   {copied&&<p role="status">{t('Copied to clipboard')}</p>}
   <p className="sw-hint">{t('For Instagram and TikTok, copy the text and link, then create a post in the platform. Media uploads may be required.')}</p>
   <div className="sw-share-destinations"><a href="https://www.tiktok.com/upload" target="_blank" rel="noopener noreferrer">TikTok ↗</a><a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer">Instagram ↗</a></div>
   {post.image&&<a href={post.image} target="_blank" rel="noopener noreferrer">{t('Open original media')} ↗</a>}
   </>}
  </div>
 </div>;
}
type Stats={followers:number;following:number;reads24h:number};
type SocialPerson={id:string;name:string;avatar?:string;url:string;isFollowing:boolean};
function SocialCounters({initial,refresh}:{initial?:Stats;refresh:()=>Promise<unknown>}){
 const [stats,setStats]=useState<Stats|undefined>(initial);
 const [kind,setKind]=useState<'followers'|'following'|null>(null);
 const [menuPerson,setMenuPerson]=useState<string|null>(null);
 const [menuAnchor,setMenuAnchor]=useState<{right:number;top:number;bottom:number}|null>(null);
 useEffect(()=>{if(!menuPerson)return;const close=()=>setMenuPerson(null);const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};window.addEventListener('resize',close);window.addEventListener('scroll',close,true);window.addEventListener('keydown',key);return()=>{window.removeEventListener('resize',close);window.removeEventListener('scroll',close,true);window.removeEventListener('keydown',key)}},[menuPerson]);
 const [people,setPeople]=useState<SocialPerson[]>([]);
 const [total,setTotal]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState('');
 const update=()=>api<Stats>('stats').then(setStats);
 useEffect(()=>{setStats(initial)},[initial]);
 useEffect(()=>{void update().catch(()=>{});const timer=setInterval(()=>void update().catch(()=>{}),15000);return()=>clearInterval(timer)},[]);
 async function list(which:'followers'|'following',offset=0){setBusy(true);setError('');try{const result=await api<{profiles:SocialPerson[];total:number}>(which+'?offset='+offset);setPeople(old=>offset?[...old,...result.profiles]:result.profiles);setTotal(result.total)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 function open(which:'followers'|'following'){setKind(which);setMenuPerson(null);setQuery('');setPeople([]);void list(which)}
 async function toggle(person:SocialPerson){if(busy)return;setMenuPerson(null);setBusy(true);try{await (person.isFollowing?api('follow/'+person.id,'DELETE'):api('follow','POST',{userId:person.id}));await update();await refresh();if(kind)await list(kind)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <div style={{width:'100%',minWidth:0}}>
  <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:4,alignItems:'center',margin:'12px 0',textAlign:'center'}}>
   <button type="button" style={{whiteSpace:'nowrap',minWidth:0,padding:'6px 2px',fontSize:'clamp(11px,3vw,14px)'}} onClick={()=>open('followers')}><b>{stats?.followers??'–'}</b> {t('Followers')}</button>
   <button type="button" style={{whiteSpace:'nowrap',minWidth:0,padding:'6px 2px',fontSize:'clamp(11px,3vw,14px)'}} onClick={()=>open('following')}><b>{stats?.following??'–'}</b> {t('Following')}</button>
   <span style={{whiteSpace:'nowrap',fontSize:'clamp(10px,2.7vw,13px)'}}><b>{stats?.reads24h??'–'}</b> {t('Feed reads / 24h')}</span>
  </div>
  {kind&&<section className="sw-card" style={{width:'100%',boxSizing:'border-box',minWidth:0,overflow:'visible'}}>
   <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}><h3 style={{margin:0,lineHeight:1.25,alignSelf:'center'}}>{t(kind==='followers'?'Followers':'Following')} ({total})</h3><button type="button" aria-label={t('Close')} title={t('Close')} onClick={()=>{setKind(null);setMenuPerson(null)}} style={{display:'inline-flex',alignItems:'center',justifyContent:'center',alignSelf:'center',flexShrink:0,width:36,height:36,minHeight:36,boxSizing:'border-box',margin:0,padding:0,fontSize:24,lineHeight:1,background:'transparent',border:'none',boxShadow:'none',color:'var(--ink)'}}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
   <input type="search" style={{width:'100%',boxSizing:'border-box',margin:'10px 0'}} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Search by name or URL')}/>
   {error&&<p role="alert">{error}</p>}
   {people.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())).map(p=><div key={p.id} style={{display:'flex',alignItems:'center',gap:8,padding:'8px 0',minWidth:0}}>
    <a href={localPublicProfile(p.url)?profilePath(p.url):p.url} target={localPublicProfile(p.url)?undefined:"_blank"} rel={localPublicProfile(p.url)?undefined:"noopener noreferrer"} style={{display:'flex',alignItems:'center',gap:10,flex:1,minWidth:0,textDecoration:'none'}}>{p.avatar?<img src={p.avatar} alt="" style={{width:36,height:36,borderRadius:'50%',objectFit:'cover',flexShrink:0}}/>:<span aria-hidden="true" style={{width:36,height:36,borderRadius:'50%',display:'grid',placeItems:'center',background:'rgba(128,128,128,.15)',flexShrink:0}}>{p.name.slice(0,2).toUpperCase()}</span>}<span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{p.name}</span></a>
    <div style={{position:'relative',flexShrink:0}}><button type="button" aria-label={t('Actions')+' · '+p.name} aria-expanded={menuPerson===p.id} onClick={e=>{const rect=e.currentTarget.getBoundingClientRect();setMenuAnchor({right:Math.max(8,window.innerWidth-rect.right),top:rect.bottom+4,bottom:window.innerHeight-rect.top+4});setMenuPerson(old=>old===p.id?null:p.id)}} style={{fontSize:24,lineHeight:1,padding:'6px 10px',background:'transparent',border:'none',boxShadow:'none',color:'var(--ink)'}}>⋮</button>{menuPerson===p.id&&menuAnchor&&createPortal(<><div aria-hidden="true" onClick={()=>setMenuPerson(null)} style={{position:'fixed',inset:0,zIndex:11000,background:'transparent'}}/><nav className="sw-globalmenu" aria-label={t('Actions')+' · '+p.name} style={{position:'fixed',right:Math.min(menuAnchor.right,Math.max(8,window.innerWidth-285)),...(menuAnchor.top+80<=window.innerHeight?{top:menuAnchor.top,bottom:'auto'}:{top:'auto',bottom:menuAnchor.bottom}),zIndex:11001}}><button type="button" disabled={busy} onClick={()=>void toggle(p)}>{t(p.isFollowing?'Unfollow':'Follow')}</button></nav></>,document.body)}</div>
   </div>)}
   {people.length<total&&<button type="button" disabled={busy} onClick={()=>void list(kind,people.length)}>{t('Load more')}</button>}
  </section>}
 </div>
}

function AdSensePlatformSettings({refresh}:{refresh:()=>Promise<unknown>}){
 const [settings,setSettings]=useState<AdSenseSettings|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 useEffect(()=>{let active=true;api('adsense-settings').then(r=>{if(active)setSettings(r.settings)}).catch(e=>{if(active)setError(String(e.message||e))});return()=>{active=false}},[]);
 async function save(e:React.FormEvent){e.preventDefault();if(!settings)return;setBusy(true);setError('');setSaved(false);try{const fn=(window as Window & {SW_confirmSensitive?:()=>Promise<void>}).SW_confirmSensitive;if(!fn)throw Error('Passkey confirmation unavailable');await fn();const result=await api('adsense-settings','PUT',settings);setSettings(result.settings);setSaved(true);await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 function change(p:Partial<AdSenseSettings>){setSettings(old=>old?{...old,...p}:old);setSaved(false)}
 return <section className="sw-card"><h2>AdSense platform settings</h2><p>{t('Instance administrator only')}</p>{error&&<p role="alert" className="sw-warning">{error}</p>}{settings&&<form className="sw-form" onSubmit={save}><label>Platform Publisher ID<input pattern="ca-pub-[0-9]{16}" placeholder="ca-pub-…" value={settings.hostPublisherId} onChange={e=>change({hostPublisherId:e.target.value,enabled:false,platformApproved:false,googleCmpPublished:false})}/></label><label>Privacy policy URL<input type="url" placeholder="https://…" value={settings.privacyUrl} onChange={e=>change({privacyUrl:e.target.value,enabled:false,googleCmpPublished:false})}/></label><p className="sw-hint"><a href="https://developers.google.com/adsense/platforms" target="_blank" rel="noopener noreferrer">AdSense for Platforms</a> · <a href="https://adsense.google.com/" target="_blank" rel="noopener noreferrer">Google Privacy &amp; messaging</a> · <a href="/ads.txt" target="_blank" rel="noopener noreferrer">ads.txt</a></p><label className="sw-adv-option"><input type="checkbox" checked={settings.platformApproved} onChange={e=>change({platformApproved:e.target.checked,...(!e.target.checked?{enabled:false}:{})})}/><span>Google has approved the platform and domain</span></label><label className="sw-adv-option"><input type="checkbox" checked={settings.googleCmpPublished} onChange={e=>change({googleCmpPublished:e.target.checked,...(!e.target.checked?{enabled:false}:{})})}/><span>Google certified consent messages published and tested</span></label><label className="sw-adv-option"><input type="checkbox" checked={settings.enabled} disabled={!settings.platformApproved||!settings.googleCmpPublished||!/^ca-pub-\d{16}$/.test(settings.hostPublisherId)||!settings.privacyUrl} onChange={e=>change({enabled:e.target.checked})}/><span>Enable Google AdSense</span></label><p className="sw-hint">Only enable after approval, publisher onboarding and verification of Google consent messages on this domain. Disable Auto ads to keep placements limited to selected publications.</p><button className="sw-primary" disabled={busy}>{t('Save')}</button>{saved&&<p role="status">{t('Saved')}</p>}</form>}</section>
}

function AdvertisingSettings({providers,profileProvider,enabled,refresh}:{providers:AdProvider[];profileProvider?:string|null;enabled:boolean;refresh:()=>Promise<unknown>}){
 const [name,setName]=useState(''),[publisherId,setPublisherId]=useState(''),[slotId,setSlotId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [providerType,setProviderType]=useState<'adsense'|'affiliate'>('adsense'),[affiliateLink,setAffiliateLink]=useState(''),[bannerText,setBannerText]=useState('');
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{await api('ad-providers','POST',{type:providerType,name,...(providerType==='adsense'?{publisherId,slotId}:{url:affiliateLink,bannerText})});setName('');setPublisherId('');setSlotId('');setAffiliateLink('');setBannerText('');await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function selectProfile(providerId:string){setBusy(true);setError('');try{await api('profile-ad-provider','PUT',{providerId:providerId||null});await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function remove(id:string){setBusy(true);try{await api('ad-providers/'+id,'DELETE');await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <div className="sw-card"><h2>{t('Ad providers')}</h2><div className="sw-form"><label>{t('Profile ad provider')}<select disabled={busy} value={profileProvider||''} onChange={e=>void selectProfile(e.target.value)}><option value="">{t('None')}</option>{providers.map(p=><option key={p.id} value={p.id}>{p.name} · {p.type==='adsense'?'Google AdSense':'Affiliate'}</option>)}</select></label><p className="sw-hint">{t('Show advertising on your public profile.')}</p></div><p>{enabled?t('Advertising configuration enabled'):t('Google AdSense is not enabled on this instance. Affiliate links are available.')}</p>{providers.map(p=><div key={p.id} className="sw-row-between"><div><strong>{p.name}</strong><p>{p.type==='adsense'?'Google AdSense · '+p.publisherId:'Affiliate · '+p.url}</p></div><button type="button" disabled={busy} onClick={()=>{if(window.confirm(t('Remove')+' '+p.name+'?'))void remove(p.id)}}>{t('Remove')}</button></div>)}<form className="sw-form" onSubmit={save}><h3>{t('Add provider')}</h3><label>Provider<select value={providerType} onChange={e=>setProviderType(e.target.value as 'adsense'|'affiliate')}><option value="adsense">Google AdSense</option><option value="affiliate">Affiliate</option></select></label><label>{t('Name')}<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>{providerType==='adsense'?<><label>Publisher ID<input required pattern="ca-pub-[0-9]{16}" placeholder="ca-pub-…" value={publisherId} onChange={e=>setPublisherId(e.target.value)}/></label><label>Ad Slot ID<input required pattern="[0-9]{10}" inputMode="numeric" value={slotId} onChange={e=>setSlotId(e.target.value)}/></label></>:<><label>Affiliate URL<input type="url" required value={affiliateLink} onChange={e=>setAffiliateLink(e.target.value)} placeholder="https://…"/></label><label>Banner text<input required maxLength={300} value={bannerText} onChange={e=>setBannerText(e.target.value)}/></label></>}{error&&<p role="alert">{error}</p>}<button className="sw-primary" disabled={busy}>{t('Save')}</button></form></div>
}

function localPublicProfile(url:string){try{const u=new URL(url,location.origin);return u.origin===location.origin&&/^\/social\/u\/[a-f0-9]{40}(?:\/index\.html|\/)?$/.test(u.pathname)}catch{return false}}
function publicationDetailPath(url:string){try{const u=new URL(url,location.origin);const m=/^\/social\/u\/([a-f0-9]{40})\/post\/([a-f0-9-]{36})\/?$/.exec(u.pathname);return u.origin===location.origin&&m?'/social/post/u_'+m[1]+'/'+m[2]:null}catch{return null}}
function PublicationDetail({page,profile,onCount,renderBookmark}:{page:string;profile:string;onCount:(post:string,count:number)=>void;renderBookmark:(item:Entry)=>React.ReactNode}){
 const [data,setData]=useState<{item:Entry;profile:Profile;owner:string;adHtml:string}|null>(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;setData(null);setError('');api('publication/'+page.slice('/social/post/'.length)).then(r=>{if(active)setData(r)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[page]);
 const item=data?.item;
 return <>{error&&<p role="alert">{error}</p>}{!data&&!error&&<p role="status">{t('Loading…')}</p>}{data&&item&&<><article className="sw-card sw-post-detail"><div className="sw-entry-head"><span className="sw-avatar">{data.profile.avatar?<img className="sw-feed-avatar-image" src={data.profile.avatar} alt=""/>:data.profile.nick.slice(0,2).toUpperCase()}</span><div className="sw-entry-identity"><strong>{data.profile.nick}</strong><span className="sw-entry-date">{new Date(item.publishedAt).toLocaleString()}</span></div></div><div className="sw-post-detail-title"><h1>{item.title}</h1>{renderBookmark(item)}</div><AdvMedia age={item.ageRating} ai={item.aiGenerated} adv={item.adv} visual={Boolean(item.storyDesign||item.images?.length||item.image&&item.mediaKind!=='file')}>{item.storyDesign?<StoryArt design={item.storyDesign} src={item.image} video={item.mediaKind==='video'}/>:item.images?.length?<Gallery images={item.images} t={t}/>:item.image&&(item.mediaKind==='file'?<a href={item.image} target="_blank" rel="noopener noreferrer">{t('Download attachment')}</a>:item.mediaKind==='video'?<video className="sw-video" src={item.image} controls playsInline/>:<Img src={item.image} alt={item.title} wide/>)}</AdvMedia><p>{item.description}</p>{!window.__VW_GUEST_MODE__&&<ReactionButton key={item.link} post={item.link} api={api} t={t}/>} {item.embedUrl&&<PeerTubePlayer key={item.embedUrl} url={item.embedUrl} link={item.link}/>} {item.externalUrl&&<LinkPreview url={item.externalUrl} t={t}/>}</article>{data.adHtml&&item.adProvider?.type==='affiliate'?<aside className="sw-card sw-affiliate-ad" aria-label={t('Advertisement')}><small>ADV · Affiliate</small><p>{item.adProvider.bannerText}</p><a href={item.adProvider.url} target="_blank" rel="sponsored noopener noreferrer">{item.adProvider.name} ↗</a></aside>:data.adHtml&&<iframe title={t('Advertisement')} className="sw-post-ad-frame" srcDoc={'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"></head><body style="margin:0;font:14px system-ui">'+data.adHtml+'</body></html>'} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"/>}<CommentsPanel inline key={item.link} target={{post:item.link,readOnly:false,title:item.title}} api={api} profile={profile} close={()=>{}} t={t} onCount={count=>onCount(item.link,count)}/></>}</>
}

function BookmarkButton({saved,busy,onClick}:{saved:boolean;busy:boolean;onClick:()=>void}){
 const label=t(saved?'Remove bookmark':'Add bookmark');
 return <button type="button" className="sw-share-button" disabled={busy} aria-label={label} aria-pressed={saved} title={label} onClick={onClick}><svg width="20" height="20" viewBox="0 0 24 24" fill={saved?'currentColor':'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg></button>
}
function FederationKeySettings({admin=false}:{admin?:boolean}){
 const [key,setKey]=useState<{keyId:string;createdAt:number}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{if(admin)return;let active=true;setKey(null);api<{keyId:string;createdAt:number}>('federation/key').then(value=>{if(active)setKey(value)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[admin,window.__VW_ACCOUNT_ID__]);
 const rotate=async()=>{if(busy||!window.confirm(t(admin?'Rotate federation keys for all profiles?':'Rotate the federation key for this profile?')))return;setBusy(true);setError('');setNotice('');try{if(admin){const result=await api<{rotated:number}>('federation/rotate-all','POST',{});setNotice(t('Profiles rotated')+': '+result.rotated)}else{setKey(await api('federation/key','POST',{}));setNotice(t('Federation key rotated'))}}catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 return <section className="sw-card sw-algorithm"><h2>{t('Federation security')}</h2><p>{t(admin?'Rotate all profile signing keys. The instance key and passkeys are not changed.':'Your profile key signs cross-server comments, reactions and messages. Rotating it does not change your passkey or profile URL.')}</p>{!admin&&key&&<><label>{t('Key fingerprint')}<code style={{overflowWrap:'anywhere',whiteSpace:'normal'}}>{key.keyId}</code></label><p>{t('Key created')}: {date(new Date(key.createdAt).toISOString())}</p></>}<button type="button" className="sw-secondary" disabled={busy||(!admin&&!key)} onClick={()=>void rotate()}>{t(admin?'Rotate all profile keys':'Rotate profile key')}</button>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}</section>
}
function App(){
 const [state,setState]=useState<SocialState|null>(null);
 const [bookmarks,setBookmarks]=useState<Bookmark[]>([]),[bookmarkBusy,setBookmarkBusy]=useState(false),[bookmarkError,setBookmarkError]=useState('');
 const loadBookmarks=async()=>{const result=await api<{bookmarks:Bookmark[]}>('bookmarks');setBookmarks(result.bookmarks)};
 useEffect(()=>{void loadBookmarks().catch(e=>setBookmarkError(e.message))},[]);
 const changeBookmark=async(kind:'post'|'search',url:string,input:object)=>{if(bookmarkBusy)return;setBookmarkBusy(true);setBookmarkError('');try{const saved=bookmarks.find(b=>b.kind===kind&&b.url===url);if(saved)await api('bookmarks/'+saved.id,'DELETE');else await api('bookmarks','POST',{kind,...input});await loadBookmarks()}catch(e){setBookmarkError((e as Error).message)}finally{setBookmarkBusy(false)}};
 const postBookmark=(item:Entry,feedSlug?:string)=><BookmarkButton saved={bookmarks.some(b=>b.kind==='post'&&b.url===item.link)} busy={bookmarkBusy} onClick={()=>void changeBookmark('post',item.link,{url:item.link,itemId:item.id,feedSlug})}/>;

 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[offline,setOffline]=useState(false);
 const [page,setPage]=useState(route());
 const [messagePeer,setMessagePeer]=useState<string|undefined>(()=>{try{const u=new URL(new URLSearchParams(location.search).get('peer')||'');return /^\/social\/u\/[a-f0-9]{40}\/$/.test(u.pathname)&&['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&!u.search&&!u.hash?u.href:undefined}catch{return undefined}});
 const messageStatus=useMessageStatus(api,window.__VW_ACCOUNT_ID__||'',!window.__VW_GUEST_MODE__&&!window.__VW_DEMO__);
 const [menu,setMenu]=useState(false);
 const globalMenuRef=useRef<HTMLElement>(null);
 useEffect(()=>{if(!menu)return;const element=globalMenuRef.current;if(!element)return;const viewport=window.visualViewport;const resize=()=>{const bottom=(viewport?.offsetTop||0)+(viewport?.height||window.innerHeight);element.style.maxHeight=Math.max(0,bottom-element.getBoundingClientRect().top-12)+'px'};resize();window.addEventListener('resize',resize);viewport?.addEventListener('resize',resize);viewport?.addEventListener('scroll',resize);return()=>{window.removeEventListener('resize',resize);viewport?.removeEventListener('resize',resize);viewport?.removeEventListener('scroll',resize)}},[menu]);
 const [commentTarget,setCommentTarget]=useState<CommentTarget|null>(null);
 const [remaining,setRemaining]=useState(Math.max(0,Math.ceil(((window.__VW_DEMO_EXPIRES__||0)-Date.now())/1000)));
 useEffect(()=>{if(!window.__VW_DEMO__)return;const tick=()=>{const n=Math.max(0,Math.ceil(((window.__VW_DEMO_EXPIRES__||0)-Date.now())/1000));setRemaining(n);if(!n)location.replace('/')};const timer=setInterval(tick,1000);tick();return()=>clearInterval(timer)},[]);
 const [notificationUnread,setNotificationUnread]=useState<number|null>(null);
 const [pushSettings,setPushSettings]=useState<PushSettings|null>(null);
 useEffect(()=>{if(!window.__VW_GUEST_MODE__)void api<PushSettings>('push').then(setPushSettings).catch(()=>{})},[]);
 const [pushBusy,setPushBusy]=useState(false);
 const changePush=(key:string,enabled:boolean)=>{if(pushBusy)return;setPushBusy(true);void api<PushSettings>('push/preferences','PUT',{key,enabled}).then(setPushSettings).catch(e=>setError((e as Error).message)).finally(()=>setPushBusy(false))};
 const [commentCounts,setCommentCounts]=useState<Record<string,number>>({});
 const [publicationMenuOpen,setPublicationMenuOpen]=useState(false);
 const [ownProfiles,setOwnProfiles]=useState<{id:string;name:string}[]>([]);
 useEffect(()=>{if(menu&&!window.__VW_GUEST_MODE__)void fetch('/api/family',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(v=>setOwnProfiles(v?.profiles||[])).catch(()=>{})},[menu]);
 const [darkMode,setDarkMode]=useState(()=>{
  try{
   const shared=localStorage.getItem('secondwatch-theme');
   return (shared??localStorage.getItem('secondwatch-feed-theme'))==='dark';
  }catch{return false}
 });
 useEffect(()=>{
  document.documentElement.dataset.secondwatchTheme=darkMode?'dark':'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',darkMode?'#201729':'#ffffff');
  try{localStorage.setItem('secondwatch-theme',darkMode?'dark':'light')}catch{}
 },[darkMode]);
 useEffect(()=>{
  const sync=(e:StorageEvent)=>{if(e.key==='secondwatch-theme')setDarkMode(e.newValue==='dark')};
  window.addEventListener('storage',sync);return ()=>window.removeEventListener('storage',sync);
 },[]);
 const [activeFeed,setActiveFeed]=useState<string|null>(feedFromPath(route()));
 const [viewer,setViewer]=useState<{feeds:Feed[];start:number}|null>(null);
 const [filter,setFilter]=useState<{feed:boolean;auction:boolean}>({feed:true,auction:true});
 const [visibleCount,setVisibleCount]=useState(40);
 const [newPosts,setNewPosts]=useState(0);
 const baseline=useRef<Set<string>|null>(null);
 const [pageBusy,setPageBusy]=useState(false);
 const pageRequest=useRef(false);
 const scrollingPages=useRef(false);
 const scopeVersion=useRef(0);
 const timelineEnd=useRef<HTMLDivElement>(null);
 useEffect(()=>{setVisibleCount(40);scopeVersion.current++;pageRequest.current=false;scrollingPages.current=false;baseline.current=null;setNewPosts(0);setPageBusy(false)},[activeFeed,filter,page]);
 const [createPicker,setCreatePicker]=useState(false);
 const [sharePost,setSharePost]=useState<SharePost|null>(null);
 const [chatShare,setChatShare]=useState<SharePost|null>(null);
 const [showProfileQr,setShowProfileQr]=useState(false);
 const [showScanner,setShowScanner]=useState(false);
 const quickCameraInput=useRef<HTMLInputElement|null>(null);
 const quickVideoInput=useRef<HTMLInputElement|null>(null);
 const videoCameraInput=useRef<HTMLInputElement|null>(null);
 const [cameraPicker,setCameraPicker]=useState(false);
 const menuTrigger=useRef<HTMLButtonElement>(null),cameraTrigger=useRef<HTMLButtonElement>(null),cameraMenu=useRef<HTMLDivElement>(null),createTrigger=useRef<HTMLButtonElement>(null),createDialog=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!menu&&!cameraPicker&&!createPicker)return;
  const contains=(el:HTMLElement|null,target:EventTarget|null)=>!!el&&target instanceof Node&&el.contains(target);
  const dismissOutside=(e:Event)=>{
   if(menu&&!contains(globalMenuRef.current,e.target)&&!contains(menuTrigger.current,e.target))setMenu(false);
   if(cameraPicker&&!contains(cameraMenu.current,e.target)&&!contains(cameraTrigger.current,e.target))setCameraPicker(false);
   if(createPicker&&!contains(createDialog.current,e.target)&&!contains(createTrigger.current,e.target))setCreatePicker(false);
  };
  const key=(e:KeyboardEvent)=>{if(e.key!=='Escape')return;if(createPicker){setCreatePicker(false);createTrigger.current?.focus()}else if(cameraPicker){setCameraPicker(false);cameraTrigger.current?.focus()}else if(menu){setMenu(false);menuTrigger.current?.focus()}};
  document.addEventListener('focusin',dismissOutside,true);
  document.addEventListener('keydown',key);
  return()=>{document.removeEventListener('focusin',dismissOutside,true);document.removeEventListener('keydown',key)};
 },[menu,cameraPicker,createPicker]);
 const avatarInput=useRef<HTMLInputElement|null>(null);
 const messageInput=useRef<HTMLTextAreaElement|null>(null);
 const [photoToEdit,setPhotoToEdit]=useState<{file:File;target:'post'|'avatar'|'gallery';index?:number}|null>(null);
 const [avatarSaving,setAvatarSaving]=useState(false);
 const cameraInput=useRef<HTMLInputElement|null>(null);
 const libraryInput=useRef<HTMLInputElement|null>(null);
 const documentInput=useRef<HTMLInputElement|null>(null);
 const [kind,setKind]=useState<'post'|'story'>('post');
 const [title,setTitle]=useState(''),[content,setContent]=useState(''),[link,setLink]=useState('');
 const [file,setPrimaryFile]=useState<File|null>(null);
 const [extraPhotos,setExtraPhotos]=useState<File[]>([]);
 const [storyDesign,setStoryDesign]=useState<StoryDesign>(defaultStoryDesign);
 const [adv,setAdv]=useState(false);
 const [aiGenerated,setAiGenerated]=useState(false);
 const [ageRating,setAgeRating]=useState<AgeRating|undefined>(undefined);
 const [adProviderId,setAdProviderId]=useState('');
 const setFile=(value:File|null)=>{setPrimaryFile(value);setExtraPhotos([]);setStoryDesign(defaultStoryDesign())};
 const galleryFiles=file?.type.startsWith('image/')?[file,...extraPhotos]:[];
 const setGalleryFiles=(files:File[])=>{setPrimaryFile(files[0]||null);setExtraPhotos(files.slice(1));};
 const chooseFiles=(files:File[])=>{
  if(!files.length)return;
  if(kind==='story'){if(!/^(image|video)\//.test(files[0].type)){setError(t('A story supports one image or video'));return}setPrimaryFile(files[0]);setExtraPhotos([]);setStoryDesign(old=>({...old,imageTransform:undefined}));return}
  if(files.every(f=>f.type.startsWith('image/'))&&(!file||file.type.startsWith('image/'))){const all=[...galleryFiles,...files];if(all.length>MAX_POST_IMAGES)setError(t('Up to 10 photos per post'));setGalleryFiles(all.slice(0,MAX_POST_IMAGES));}
  else {if(files.length>1){setError(t('Choose photos or one attachment'));return}setPrimaryFile(files[0]);setExtraPhotos([])}
 };
 const changeKind=(next:'post'|'story')=>{if(next==='story'&&(extraPhotos.length>0||(file&&!/^(image|video)\//.test(file.type)))){setError(t('A story supports one image or video'));return}setKind(next);};
 const [preparedFile,setPreparedFile]=useState<File|null>(null);
 const [mediaPreview,setMediaPreview]=useState<string|null>(null);
 const [previewBusy,setPreviewBusy]=useState(false);
 useEffect(()=>{
  if(page==='/social/create'&&file?.type.startsWith('image/')){
   const frame=requestAnimationFrame(()=>messageInput.current?.focus());
   return ()=>cancelAnimationFrame(frame);
  }
 },[page,file]);
 useEffect(()=>{
  let cancelled=false;
  let objectUrl:string|null=null;
  setMediaPreview(null);
  setPreparedFile(null);
  if(!file){setPreviewBusy(false);return}
  setPreviewBusy(true);
  // Preview exactly the photo that will be uploaded. Direct previews of some
  // full-resolution Android camera files fail even when the server can process them.
  void (async()=>{
   try{
    const prepared=await preparePhoto(file);
    if(cancelled)return;
    let preview:string;
    if(prepared.type.startsWith('image/')){
     // Compact JPEG as data URL avoids Android WebView/PWA blob URL rendering issues.
     preview=await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('Preview could not be read'));
      reader.onerror=()=>reject(reader.error||Error('Preview could not be read'));
      reader.readAsDataURL(prepared);
     });
    }else{
     objectUrl=URL.createObjectURL(prepared);
     preview=objectUrl;
    }
    if(cancelled)return;
    setPreparedFile(prepared);
    setMediaPreview(preview);
    setPreviewBusy(false);
   }catch{
    if(cancelled)return;
    setError(t('The photo could not be processed. Please choose another one.'));
    setPreviewBusy(false);
    setFile(null);
   }
  })();
  return ()=>{cancelled=true;if(objectUrl)URL.revokeObjectURL(objectUrl)};
 },[file]);
 const [nick,setNick]=useState(''),[bio,setBio]=useState(''),[homepage,setHomepage]=useState('');
 const [editingProfile,setEditingProfile]=useState(false);
 const [profileCommentDraft,setProfileCommentDraft]=useState<CommentPolicy>(()=>commentPolicy(undefined));
 const [publicationTab,setPublicationTab]=useState<'post'|'story'>('post');
 const myPublications=profilePublications(state?.posts||[],publicationTab);
 const [followedWatches,setFollowedWatches]=useState<FollowedWatch[]>([]);
 const reloadWatches=useCallback(async()=>{const result=await watchApi<{watches:FollowedWatch[]}>('state');setFollowedWatches(result.watches)},[]);
 useEffect(()=>{if(!page.startsWith('/social/settings'))return;let stopped=false;const refresh=()=>void reloadWatches().catch(e=>{if(!stopped)setError((e as Error).message)});refresh();const timer=setInterval(refresh,15000);return ()=>{stopped=true;clearInterval(timer)}},[page,reloadWatches]);
 const [url,setUrl]=useState(''),[sourceName,setSourceName]=useState('');
 const [candidates,setCandidates]=useState<{url:string;name:string}[]>([]);
 const [sharedChoice,setSharedChoice]=useState<{url:string;note:string;reason:'multiple'|'uncertain'}|null>(null);
 const [alreadyFollowingNotice,setAlreadyFollowingNotice]=useState(false);
 const [working,setWorking]=useState(false);
 const [blacklistEditable,setBlacklistEditable]=useState(false);
 useEffect(()=>{setBlacklistEditable(false);if(page!=='/social/settings')return;let active=true;void blacklistRequest('/api/blacklist').then(d=>{if(active)setBlacklistEditable(Boolean(d.editable))}).catch(()=>{});return()=>{active=false}},[page]);
 const algorithm=useMemo(()=>normalizeAlgorithm(state?.algorithm),[state?.algorithm]);
 const sharedComposerHandled=useRef<string|null>(null);
 const nav=useCallback((path:string)=>{const next=new URL(path,location.origin);if(window.__VW_ACCOUNT_ID__!==window.__VW_PRINCIPAL_ID__)next.searchParams.set('profile',window.__VW_ACCOUNT_ID__||'');window.history.pushState({swInternalBack:true},'',next.pathname+next.search);setPage(path);setActiveFeed(feedFromPath(path));setViewer(null);setMenu(false);setCreatePicker(false);setCameraPicker(false);window.scrollTo(0,0)},[]);
 const openShare=async(entry:{title:string;link:string;image?:string|null})=>{
  const url=shareUrl(entry.link,location.origin);if(!url){setError(t('No shareable link'));return}
  const post:SharePost={title:entry.title.trim()||t('Post'),url,image:entry.image&&!entry.image.startsWith('/api/images/')?shareUrl(entry.image,location.origin):null};
  setSharePost(post);
 };
 const shareOnSecondWatch=(post:SharePost,kind:'post'|'story')=>{setSharePost(null);setKind(kind);setAdv(false);setAiGenerated(false);setAgeRating(undefined);setAdProviderId('');setTitle((/^\/social\/u\/[a-f0-9]{40}\/post\/[a-f0-9-]{36}$/.test(new URL(post.url).pathname)?'':post.title.slice(0,120)));setContent('');setFile(null);setLink(post.url);setAlreadyFollowingNotice(false);setError('');nav('/social/create')};
 const startPost=(type:'post'|'story')=>{setFile(null);setAdv(false);setAiGenerated(false);setAgeRating(undefined);setAdProviderId('');setTitle('');setContent('');setLink('');setKind(type);nav('/social/create')};
 useEffect(()=>{const pop=()=>{setPage(route());setActiveFeed(feedFromPath(route()));setViewer(null);setMenu(false);setCameraPicker(false);setCreatePicker(false)};window.addEventListener('popstate',pop);return ()=>window.removeEventListener('popstate',pop)},[]);
 const clearPrivateCache=()=>{try{for(const key of Object.keys(localStorage))if(key.startsWith('secondwatch-social-preview-'))localStorage.removeItem(key)}catch{}};
 const cacheKey='secondwatch-social-preview-'+(window.__VW_ACCOUNT_ID__||'anonymous');
 useEffect(()=>{clearPrivateCache()},[]);
 const refreshVersion=useRef(0);const sessionSeen=useRef(new Set<string>());
 const reload=useCallback(async(background=false)=>{
  if(!background)scrollingPages.current=false;
  const version=++refreshVersion.current;
  try{
   const params=new URLSearchParams({paged:'1',feed:activeFeed||'',feeds:filter.feed?'1':'0',auctions:filter.auction?'1':'0'});
   if(background&&baseline.current)params.set('updates','1');
   const next=await api<SocialState>('state?'+params);if(!background&&!window.__VW_GUEST_MODE__)void api<PushSettings>('push').then(value=>{if(version===refreshVersion.current)setPushSettings(value)}).catch(()=>{});next.seen=[...new Set([...next.seen,...sessionSeen.current])];
   if(version!==refreshVersion.current)return;
   const keys=(next.updateKeys||next.timeline.map(({feedSlug,item})=>({key:feedSlug+':'+item.id,at:item.publishedAt}))).map(v=>v.key);
   const checking=background&&params.has('updates')&&!!baseline.current;
   if(checking){setNewPosts(keys.filter(k=>!baseline.current!.has(k)).length);setState(old=>old?{...next,timeline:old.timeline,timelinePage:old.timelinePage,read:[...new Set([...(next.read||[]),...(old.read||[])])]}:next)}
   else {baseline.current=new Set(keys);setNewPosts(0);setState(next)}
   setNotificationUnread(null);if(!background){setNick(next.profile.nick);setBio(next.profile.bio);setHomepage(next.profile.link)}
   // Authenticated feed data is retained in React memory only.
   setOffline(false);if(!background)setError('');
  }catch(e){
   if(version!==refreshVersion.current)return;
   setOffline(true);if(background)return;
   try{
    const cached=null as SocialState|null;
    if(cached?.feeds&&cached?.profile){setState({...cached,seen:[...new Set([...(cached.seen||[]),...sessionSeen.current])]});setNick(cached.profile.nick);setBio(cached.profile.bio);setHomepage(cached.profile.link)}
    else setError((e as Error).message);
   }catch{setError((e as Error).message)}
  }finally{if(version===refreshVersion.current)setLoading(false)}
 },[cacheKey,activeFeed,filter.feed,filter.auction]);
 useEffect(()=>{void reload()},[reload]);
 useEffect(()=>{
  if(!['/social','/social/','/social/settings','/social/settings/algorithm'].includes(page)&&!page.startsWith('/social/f/'))return;
  if(working)return;
  let busy=false;const refresh=async()=>{if(busy||document.hidden)return;busy=true;try{await reload(true)}finally{busy=false}};
  const timer=setInterval(()=>void refresh(),30000);
  const onVisible=()=>{if(!document.hidden)void refresh()};document.addEventListener('visibilitychange',onVisible);
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',onVisible)};
 },[page,working,reload]);
 useEffect(()=>{
  if('serviceWorker' in navigator&&window.isSecureContext)void navigator.serviceWorker.register('/sw.js').catch(()=>{});
  const params=new URLSearchParams(location.search);const error=params.get('shareError');if(error){setError(t(error));window.history.replaceState(null,'',profilePath(location.pathname))}
  try{const pending=sessionStorage.getItem('secondwatch-pending-feed-share')||sessionStorage.getItem('vinted-watch-pending-share');if(pending){sessionStorage.removeItem('secondwatch-pending-feed-share');sessionStorage.removeItem('vinted-watch-pending-share');if(!params.has('add'))location.replace('/social/follow?'+new URLSearchParams({add:pending}).toString())}}catch{}
 },[]);

 // The form, QR scanner and PWA share all enter this same decision flow.
 const followLink=useCallback(async(raw:string,note='',displayName='')=>{
  const classified=classifyFollowLink(new URLSearchParams({url:raw}));
  setCandidates([]);setSharedChoice(null);setError('');setAlreadyFollowingNotice(false);
  if(!classified){setError(t('Enter a valid URL'));return}
  const link=classified.url;
  setUrl(link);setWorking(true);
  const draft=(duplicate=false)=>{setAlreadyFollowingNotice(duplicate);setKind('post');setAdv(false);setAiGenerated(false);setAgeRating(undefined);setAdProviderId('');setTitle('');setContent(note);setFile(null);setLink(link);nav('/social/create')};
  const done=async()=>{setUrl('');setSourceName('');setCandidates([]);await reload();nav('/social')};
  try{
   if(classified.kind==='unsupported-vinted'){setError(t('Share a Vinted catalog or brand search, not an item page'));return}
   if(classified.kind==='search'){
    try{await watchApi('watches','POST',{url:link});await done()}catch(e){setError((e as Error).message)}
    return;
   }
   const homepage=['','/','/index.html'].includes(new URL(link).pathname);
   try{
    const found=await api<{candidates:{url:string;name:string}[]}>('discover','POST',{url:link});
    const current=await api<SocialState>('state');
    if(found.candidates.some(candidate=>current.sources.some(source=>source.url===candidate.url))){draft(true);return}
    if(found.candidates.length===1&&(homepage||isExplicitFeedLink(link))){
     await api('sources','POST',{url:found.candidates[0].url,name:displayName||found.candidates[0].name});await done();
    }else if(found.candidates.length){setCandidates(found.candidates);setSharedChoice({url:link,note,reason:'multiple'})}
    else throw Error('No followable feed found at this URL');
   }catch(e){
    if(/Already following this feed|Already following this user/i.test((e as Error).message)){draft(true);return}
    if(homepage&&!isExplicitFeedLink(link)){setSharedChoice({url:link,note,reason:'uncertain'})}
    else if(!isExplicitFeedLink(link))draft();
    else setError((e as Error).message);
   }
  }finally{setWorking(false)}
 },[nav,reload]);
 // Consume the URL before starting work, so rerenders cannot repeat a follow.
 useEffect(()=>{
  if(!page.startsWith('/social/follow'))return;
  const params=new URLSearchParams(window.location.search);
  const shared=params.get('add');
  if(!shared)return;
  window.history.replaceState(null,'',profilePath('/social/follow'));
  void followLink(shared,(params.get('note')||'').slice(0,5000));
 },[page,followLink]);

 // Handle file, plain text, or URL sent through the Android PWA share sheet.
 useEffect(()=>{
  if(!page.startsWith('/social/create'))return;
  const query=window.location.search;
  if(!query||query===sharedComposerHandled.current)return;
  const params=new URLSearchParams(query);
  if(!params.has('upload')&&!params.has('text')&&!params.has('url'))return;
  sharedComposerHandled.current=query;
  window.history.replaceState(null,'',profilePath('/social/create'));
  setKind('post');setAdv(false);setAiGenerated(false);setAgeRating(undefined);setAdProviderId('');setTitle('');setContent((params.get('text')||'').slice(0,5000));
  setLink(params.get('url')||'');setError('');setFile(null);
  const token=params.get('upload');
  if(token&&/^[a-f0-9-]{36}$/.test(token)){
   void fetch('/api/social/shared-file/'+token,{headers:{'X-SecondWatch-Profile':window.__VW_ACCOUNT_ID__||''}}).then(async response=>{
    if(!response.ok)throw Error('Shared file expired. Share it again.');
    const type=response.headers.get('content-type')||'application/octet-stream';
    const name=decodeURIComponent(response.headers.get('x-shared-filename')||'shared-file');
    const blob=await response.blob();
    setFile(new File([blob],name,{type}));
   }).catch(error=>setError((error as Error).message));
  }
 },[page]);

 useEffect(()=>{const back=()=>void reload();const gone=()=>setOffline(true);window.addEventListener('online',back);window.addEventListener('offline',gone);return ()=>{window.removeEventListener('online',back);window.removeEventListener('offline',gone)}},[reload]);
 const openComments=(feed:Feed,item:Entry)=>{setCommentTarget({post:item.commentsUrl||feed.type==='user'?item.link:undefined,feed:feed.slug,item:item.id,count:item.commentCount,readOnly:!(item.commentsUrl||feed.type==='user'),title:item.title})};
 const reactionButton=(feed:Feed,item:Entry,onOpen?:(v:boolean)=>void)=>!window.__VW_GUEST_MODE__&&(item.reactionsUrl||publicationDetailPath(item.link))?<ReactionButton key={item.link} post={item.link} api={api} t={t} onOpen={onOpen}/>:null;
 const commentButton=(feed:Feed,item:Entry)=>{const writable=!!item.commentsUrl||feed.type==='user';if(!writable&&!item.commentFeed&&item.commentCount===undefined)return null;return <CommentButton t={t} count={commentCounts[item.link||feed.slug+':'+item.id]??item.commentCount} onClick={()=>openComments(feed,item)}/>};
 const updatePublicationPolicy=async(id:string,policy:CommentPolicy)=>{await api('posts/'+id+'/comment-policy','PUT',policy);setState(old=>old?{...old,posts:old.posts.map(p=>p.id===id?{...p,commentPolicy:policy}:p)}:old)};
 const deletePublication=async(id:string)=>{await api('posts/'+id,'DELETE');setViewer(null);await reload()};
 const ownMenu=(id:string,onOpen?:(v:boolean)=>void)=><PublicationMenu key={id} policy={state?.posts.find(p=>p.id===id)?.commentPolicy} onPolicy={p=>updatePublicationPolicy(id,p)} onDelete={()=>deletePublication(id)} onOpen={onOpen} t={t}/>;
 const doAction=async(fn:()=>Promise<unknown>)=>{if(working)return;setWorking(true);setError('');try{await fn();await reload()}catch(e){setError((e as Error).message)}finally{setWorking(false)}};
 const feeds=state?.feeds||[];
 const visible=(feed:Feed)=>(!activeFeed||feed.slug===activeFeed)&&(feed.type==='auction'?filter.auction:filter.feed);
 const stories=feeds.filter(visible).map(feed=>({...feed,items:(feed.type==='auction'?feed.items.flatMap(batch=>(batch.slides||[batch]).map(slide=>({...slide,id:batch.id+'-'+slide.id}))):storyItems(feed.type,feed.items)).filter(item=>!state?.seen.includes(feed.slug+':'+item.id))})).filter(f=>f.items.length);
 const personal=feeds.find(f=>f.slug==='me');
 const [autoRead,setAutoRead]=useState<string[]>([]);
 // Defer ranking changes caused by this session's automatic reads until leaving/reopening the timeline.
 useEffect(()=>{setAutoRead([])},[page,activeFeed,filter,algorithm]);
 const deferredRead=new Set(autoRead);
 const timeline=useMemo(()=>state?.timelinePage?state.timeline.flatMap(({feedSlug,item})=>{const feed=state.feeds.find(f=>f.slug===feedSlug);return feed&&visible(feed)?[{feed,item}]:[]}):rankFeed(feeds.filter(visible).flatMap(feed=>timelineItems(feed.type,feed.items).map(item=>({feed,item}))),algorithm,(state?.read||[]).filter(key=>!deferredRead.has(key))),[state,activeFeed,filter,algorithm,autoRead]);
 const hasMore=!!state?.timelinePage?.cursor;
 const loadNext=async()=>{const current=state?.timelinePage;if(!current?.cursor||pageRequest.current)return;pageRequest.current=true;scrollingPages.current=true;setPageBusy(true);const version=scopeVersion.current;try{const params=new URLSearchParams({cursor:current.cursor,feed:activeFeed||'',feeds:filter.feed?'1':'0',auctions:filter.auction?'1':'0'});const next=await api<TimelinePage&{items:SocialState['timeline']}>('timeline?'+params);if(version!==scopeVersion.current)return;setState(old=>old?.timelinePage?.token===current.token?{...old,timeline:[...old.timeline,...next.items],timelinePage:{cursor:next.cursor,token:next.token,total:next.total}}:old);setVisibleCount(n=>n+40)}catch(e){if(version!==scopeVersion.current)return;if((e as Error).message==='Timeline expired'){setVisibleCount(40);await reload()}else setError((e as Error).message)}finally{if(version===scopeVersion.current){pageRequest.current=false;setPageBusy(false)}}};
 const saveAlgorithm=(next:FeedAlgorithm)=>void doAction(()=>api('algorithm','PUT',next));
 const updateAlgorithm=(patch:Partial<FeedAlgorithm>)=>saveAlgorithm({...algorithm,...patch});
 const setPriority=(slug:string,value:Priority)=>{const priorities={...algorithm.priorities};if(value==='normal')delete priorities[slug];else priorities[slug]=value;updateAlgorithm({priorities})};
 const pendingReads=useRef(new Set<string>()),readTimer=useRef<ReturnType<typeof setTimeout>|null>(null),readBusy=useRef(false);
 const flushReads=useCallback(async()=>{if(readBusy.current||!pendingReads.current.size)return;readBusy.current=true;const ids=[...pendingReads.current].slice(0,100);try{await api('read','POST',{ids,read:true});ids.forEach(id=>pendingReads.current.delete(id))}catch{}finally{readBusy.current=false;if(pendingReads.current.size)readTimer.current=setTimeout(()=>void flushReads(),3000)}},[]);
 const autoMarkRead=useCallback(async(id:string)=>{pendingReads.current.add(id);setAutoRead(old=>old.includes(id)?old:[...old,id]);setState(old=>old?{...old,read:[...new Set([...(old.read||[]),id])]}:old);if(readTimer.current)clearTimeout(readTimer.current);readTimer.current=setTimeout(()=>void flushReads(),2000)},[flushReads]);
 useEffect(()=>{const flush=()=>{if(document.hidden)void flushReads()};document.addEventListener('visibilitychange',flush);return()=>{document.removeEventListener('visibilitychange',flush);if(readTimer.current)clearTimeout(readTimer.current);void flushReads()}},[flushReads]);
 useEffect(()=>{const node=timelineEnd.current;if(!node||pageBusy||(visibleCount>=timeline.length&&!hasMore)||typeof IntersectionObserver==='undefined')return;const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){if(visibleCount<timeline.length)setVisibleCount(n=>n+40);else void loadNext()}},{rootMargin:'400px'});observer.observe(node);return ()=>observer.disconnect()},[visibleCount,timeline.length,page,hasMore,pageBusy,state?.timelinePage?.cursor]);
 const switchFeed=(slug:string)=>{nav('/social/f/'+encodeURIComponent(slug))};
 const markSeen=useCallback((ids:string[])=>{const keys=[...new Set(ids)];if(!keys.length)return;keys.forEach(key=>sessionSeen.current.add(key));setState(old=>old?{...old,seen:[...new Set([...old.seen,...keys])]}:old);void (async()=>{try{for(let n=0;n<keys.length;n+=1000)await api('seen','POST',{ids:keys.slice(n,n+1000)})}catch(e){setError((e as Error).message)}})()},[]);
 const saveAvatar=async(photo:File)=>{
  if(avatarSaving)return;
  setAvatarSaving(true);setError('');
  try{
   const prepared=await preparePhoto(photo);
   const response=await fetch('/api/social/media',{method:'POST',headers:{'Content-Type':prepared.type,'X-SecondWatch-Profile':window.__VW_ACCOUNT_ID__||''},body:prepared});
   const data=await response.json();
   if(!response.ok||data.kind!=='image')throw Error(uploadError(data.error||'Profile photo upload failed'));
   await api('profile','PUT',{nick:state?.profile.nick||nick,bio:state?.profile.bio||'',link:state?.profile.link||'',displayName:state?.profile.displayName||nick,avatar:data.url});
   setPhotoToEdit(null);
   await reload();
  }catch(e){setError((e as Error).message)}
  finally{setAvatarSaving(false)}
 };
 const selectAvatar=(photo:File|null)=>{
  if(!photo)return;
  if(!photo.type.startsWith('image/')){setError(t('Choose an image'));return}
  setPhotoToEdit({file:photo,target:'avatar'});
 };
 const submitPost=async(e:React.FormEvent)=>{e.preventDefault();await doAction(async()=>{
  let media:string|null=null;let mediaKind:'image'|'video'|'file'='image';const images:string[]=[];let design=storyDesign;
  if(kind==='story'){if(extraPhotos.length||file&&!/^(image|video)\//.test(file.type))throw Error(t('A story supports one image or video'));if(file?.type.startsWith('video/'))design={...design,duration:await storyVideoDuration(file)};else design={...design,duration:undefined};}
  if(file){
   // Reuse the already-decoded and previewed media; never upload the raw camera file.
   if(previewBusy||!preparedFile)throw Error(t('Photo is being prepared. Please try again.'));
   const prepared=preparedFile;
   if(prepared.size>15_000_000)throw Error(t('Photo or video exceeds 15 MB. Choose a smaller file.'));
   let res:Response;
   try{res=await fetch('/api/social/media',{method:'POST',headers:{'Content-Type':prepared.type,'X-SecondWatch-Profile':window.__VW_ACCOUNT_ID__||''},body:prepared})}
   catch{throw Error(t('Upload failed. Check your connection and try again.'))}
   const data=await res.json().catch(()=>({error:t('Upload failed. Check your connection and try again.')}));
   if(!res.ok)throw Error(uploadError(data.error||t('Upload failed. Check your connection and try again.')));
   media=data.url;mediaKind=data.kind;
   if(mediaKind==='image'&&media)images.push(media);
  }
  for(const photo of extraPhotos){const prepared=await preparePhoto(photo);if(prepared.size>15_000_000)throw Error(t('Photo or video exceeds 15 MB. Choose a smaller file.'));const res=await fetch('/api/social/media',{method:'POST',headers:{'Content-Type':prepared.type,'X-SecondWatch-Profile':window.__VW_ACCOUNT_ID__||''},body:prepared});const data=await res.json();if(!res.ok||data.kind!=='image')throw Error(uploadError(data.error||'Upload failed'));images.push(data.url)}
  await api('posts','POST',{adv:adv||!!adProviderId,aiGenerated,ageRating:ageRating??null,adProviderId:adProviderId||null,type:kind,title,text:content,image:media,mediaKind,link:link||null,...(images.length>1?{images}:{}),...(kind==='story'?{storyDesign:design}:{})});
  setAdv(false);setAiGenerated(false);setAgeRating(undefined);setAdProviderId('');setTitle('');setContent('');setLink('');setFile(null);setAlreadyFollowingNotice(false);setPublicationTab(kind);nav('/social/me');
 })};
 const section=page==='/social/messages'?'messages':page==='/social/preferences'?'preferences':page==='/social/notifications'?'notifications':page==='/social/bookmarks'?'bookmarks':page==='/social/settings/notifications'?'push-settings':page==='/social/settings/federation'?'federation':page==='/social/settings/blacklist'?'blacklist':['/social/settings/health','/social/settings/system'].includes(page)?'health':page.startsWith('/social/post/')?'post':page==='/social/settings/advertising'?'advertising':page==='/social/family'?'family':page.startsWith('/social/create')?'create':page.startsWith('/social/follow')?'follow':page.startsWith('/social/me')?'me':page.startsWith('/social/devices')?'devices':page==='/social/settings/algorithm'?'algorithm':page.startsWith('/social/settings')?'settings':'timeline';
 const openMessages=(peer?:string)=>{setMessagePeer(peer);nav('/social/messages')};
 if(section==='messages')return messageStatus?.available?<Messages key={messagePeer||'inbox'} api={api} t={t} profile={new URL('/social/u/'+(window.__VW_ACCOUNT_ID__||'').slice(2)+'/',location.origin).href} revision={messageStatus.revision} initialPeer={messagePeer} close={()=>nav('/social')}/>:<main className="sw-social-main"><button className="sw-secondary" onClick={()=>nav('/social')}>{t('Back')}</button><p>{t(window.__VW_DEMO__||window.__VW_GUEST_MODE__||messageStatus&&!messageStatus.available?'Messaging unavailable':'Loading…')}</p></main>;
 return <div className={'sw-social-shell'+(section==='create'&&kind==='post'?' sw-post-editor-page':'')}>
  <header className="sw-globalbar">
   {(menu||cameraPicker)&&<div className="sw-header-dismiss-layer" aria-hidden="true" onPointerDown={e=>{e.preventDefault();e.stopPropagation()}} onClick={e=>{e.preventDefault();e.stopPropagation();setMenu(false);setCameraPicker(false)}}/>}
   {section==='timeline'&&!activeFeed?<div className="sw-header-filters" role="group" aria-label={t('Filter timeline')}>
    <label className="sw-header-filter" title={t('Show feeds')}><input type="checkbox" checked={filter.feed} aria-label={t('Show feeds')} onChange={e=>{setFilter(old=>({...old,feed:e.target.checked}));if(section!=='timeline'||activeFeed)nav('/social')}}/><span><svg aria-hidden="true" focusable="false" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="5" cy="19" r="1.5" fill="currentColor" stroke="none"/><path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/></svg></span></label>
    <label className="sw-header-filter" title={t('Show searches')}><input type="checkbox" checked={filter.auction} aria-label={t('Show searches')} onChange={e=>{setFilter(old=>({...old,auction:e.target.checked}));if(section!=='timeline'||activeFeed)nav('/social')}}/><span><svg aria-hidden="true" focusable="false" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.3 15.3 5.2 5.2M10.5 7.5v3l2 1.5"/></svg></span></label>
   </div>:<button type="button" className="sw-icon-btn sw-header-back" aria-label={t('Back')} title={t('Back')} onClick={()=>{if(window.history.state?.swInternalBack)window.history.back();else nav('/social')}}><svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5m7-7-7 7 7 7"/></svg></button>}
   <div className="sw-topactions">{window.__VW_DEMO__&&<span title="Demo account expiry" style={{fontVariantNumeric:"tabular-nums",fontSize:12,color:remaining<=300?"#ffe09a":"white"}}>{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,"0")}</span>}<button ref={cameraTrigger} type="button" className="sw-icon-btn" aria-expanded={cameraPicker} onClick={()=>{setMenu(false);setCreatePicker(false);setCameraPicker(v=>!v)}} aria-label={t('Take a photo for a post')} title={t('Take a photo for a post')}><svg aria-hidden="true" focusable="false" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/></svg></button><button ref={createTrigger} className="sw-icon-btn" onClick={()=>{setMenu(false);setCameraPicker(false);setCreatePicker(true)}} aria-expanded={createPicker} aria-label={t('Create or follow a feed')} aria-haspopup="dialog"><svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg></button>{messageStatus?.available&&<button type="button" className="sw-icon-btn sw-bell" aria-label={t('Messages')} onClick={()=>openMessages()}><MessageIcon/>{messageStatus.unread>0&&<b>{Math.min(99,messageStatus.unread)}</b>}</button>}{!window.__VW_GUEST_MODE__&&<button type="button" className="sw-icon-btn sw-bell" aria-label={t('Notifications')} onClick={()=>{setNotificationUnread(null);nav('/social/notifications')}}><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>{((messageStatus?.interactions??notificationUnread??state?.notificationUnread??0)+(messageStatus?.unread||0))>0&&<b>{Math.min(99,(messageStatus?.interactions??notificationUnread??state?.notificationUnread??0)+(messageStatus?.unread||0))}</b>}</button>}
    <input ref={quickCameraInput} className="sw-file-hidden" type="file" accept="image/*" capture="environment" aria-label={t('Take a photo for a post')} onChange={e=>{
     const photo=e.target.files?.[0];e.target.value='';
     if(!photo)return;
     setKind('post');setAdv(false);setAiGenerated(false);setAgeRating(undefined);setAdProviderId('');setTitle('');setContent('');setLink('');setFile(photo);nav('/social/create');
    }}/>
    
    <input ref={quickVideoInput} className="sw-file-hidden" type="file" accept="video/mp4,video/webm" capture="environment" onChange={e=>{const v=e.target.files?.[0];e.target.value='';if(v){setKind('story');setAdv(false);setAiGenerated(false);setAgeRating(undefined);setAdProviderId('');setTitle('');setContent('');setLink('');setFile(v);nav('/social/create')}}}/>
    {cameraPicker&&<div ref={cameraMenu} className="sw-camera-picker"><button type="button" onClick={()=>{setCameraPicker(false);quickCameraInput.current?.click()}}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/></svg></span><strong>{t('Take a photo')}</strong></button><button type="button" onClick={()=>{setCameraPicker(false);quickVideoInput.current?.click()}}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4"/></svg></span><strong>{t('Record video')}</strong></button></div>}
    <div className="sw-menuholder"><button ref={menuTrigger} className="sw-icon-btn" aria-expanded={menu} aria-label={t('Open settings menu')} onClick={()=>{setCameraPicker(false);setCreatePicker(false);setMenu(v=>!v)}}><svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>
    {menu&&<nav ref={globalMenuRef} className="sw-globalmenu sw-globalmenu-main" aria-label={t('Open settings menu')}>
     {ownProfiles.length>1&&<label className="sw-menu-lang">{t('Current profile')}<select value={window.__VW_ACCOUNT_ID__} onChange={e=>location.assign('/social?profile='+encodeURIComponent(e.target.value))}>{ownProfiles.map(p=><option key={p.id} value={p.id}>{t(p.name)}</option>)}</select></label>}
     <button onClick={()=>nav('/social/me')}>{t('My profile')}</button>
     {!window.__VW_DEMO__&&!window.__VW_GUEST_MODE__&&<button onClick={()=>nav('/social/family')}>{t('Family and profiles')}</button>}
     <button onClick={()=>nav('/social/settings')}>{t('Followed')}</button>
     <button onClick={()=>{nav('/social/bookmarks');void loadBookmarks().catch(e=>setBookmarkError(e.message))}}>{t('Bookmarks')}</button>
     <button onClick={()=>nav('/social/preferences')}>{t('Settings')}</button>
     <label className="sw-theme-toggle">
      <span>{t('Dark mode')}</span>
      <input type="checkbox" role="switch" aria-label={t('Dark mode')} checked={darkMode} onChange={e=>setDarkMode(e.target.checked)}/>
      <span className="sw-theme-track" aria-hidden="true"><span className="sw-theme-thumb"/></span>
     </label>
     {!window.__VW_DEMO__&&!window.__VW_RESTRICTED__&&<button onClick={()=>nav('/social/devices')}><svg className="sw-ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="5"/><path d="m12 11 8-8 2 2-3 3 2 2-3 3-2-2-3 3"/></svg> {t('Devices')}</button>}
     <label className="sw-menu-lang">{t('Language')}
      <select value={window.SW_I18N?.lang||'en'} onChange={e=>{try{localStorage.setItem('secondwatch-language',e.target.value)}catch{}window.location.reload()}}>
       <option value="en">English</option><option value="it">Italiano</option><option value="fr">Français</option><option value="es">Español</option><option value="pt">Português</option>
      </select>
     </label>
     <a href="/help">{t('Help & how it works')}</a>
     <button onClick={async()=>{if(window.confirm(t('Sign out?'))){const response=await fetch('/api/logout',{method:'POST'});if(!response.ok){setError(t('Sign out failed'));return}clearPrivateCache();window.location.href='/'}}}>{t('Sign out')}</button>
    </nav>}</div>
   </div>
  </header>
  <main className={"sw-social-main"+(section==='post'?' sw-post-detail-page':'')}>
  {section==='notifications'&&messageStatus?.available&&<button className="sw-card sw-dm-notice" onClick={()=>openMessages()}><MessageIcon/><span>{t('Messages')}</span><strong>{messageStatus.unread}</strong></button>}
  {section==='notifications'&&<Notifications api={api} t={t} onUnread={setNotificationUnread} openPost={post=>{const path=publicationDetailPath(post);if(path)nav(path)}}/>}
   {section!=='timeline'&&section!=='me'&&section!=='devices'&&section!=='post'&&section!=='notifications'&&<div className="sw-section-heading"><h1>{section==='create'?(kind==='post'?t('New post'):t('New story')):section==='follow'?t('Follow a new feed or search'):section==='advertising'?t('Advertising'):section==='algorithm'?t('My algorithm'):section==='family'?t('Family and profiles'):section==='health'?t('System'):section==='push-settings'?t('Notifications'):section==='federation'?t('Federation security'):section==='blacklist'?t('Blacklist'):section==='bookmarks'?t('Bookmarks'):section==='preferences'?t('Settings'):t('Followed')}</h1></div>}
   {error&&<div className="sw-error" role="alert">{error}<button onClick={()=>setError('')}>✕</button></div>}
   {offline&&<div className="sw-offline" role="status">{t('Offline or unreachable: showing your latest saved timeline.')}</div>}
   {loading&&<p className="sw-loading">{t('Loading timeline…')}</p>}
   {state&&section==='post'&&<PublicationDetail page={page} renderBookmark={postBookmark} profile={state.publicUrl} onCount={(post,count)=>setCommentCounts(old=>({...old,[post]:count}))}/>}
   {bookmarkError&&<p role="alert" className="sw-error">{bookmarkError}<button onClick={()=>setBookmarkError('')}>×</button></p>}
   {section==='bookmarks'&&<div className="sw-timeline">{!bookmarks.length&&<p className="sw-empty">{t('No bookmarks yet')}</p>}{bookmarks.map(b=><article className="sw-card" key={b.id}><div className="sw-entry-head"><div className="sw-entry-identity"><strong>{b.sourceName}</strong><small>{t('Saved')}: {date(b.savedAt)}</small></div><span className="sw-tag">{t(b.kind==='search'?'Search':'Post')}</span><BookmarkButton saved busy={bookmarkBusy} onClick={()=>void changeBookmark(b.kind,b.url,{})}/></div><h2>{b.title}</h2>{b.image&&<Img src={b.image} alt={b.title} wide/>}{b.description&&<p>{b.description}</p>}<a href={b.kind==='post'?(publicationDetailPath(b.url)||b.url):b.url} target={b.kind==='post'&&publicationDetailPath(b.url)?undefined:'_blank'} rel="noopener noreferrer" onClick={e=>{const path=b.kind==='post'?publicationDetailPath(b.url):undefined;if(path&&!e.metaKey&&!e.ctrlKey){e.preventDefault();nav(path)}else if(b.kind==='search'&&b.feedSlug&&state?.feeds.some(f=>f.slug===b.feedSlug)){e.preventDefault();nav('/social/f/'+b.feedSlug)}}}>{t('Open')} ↗</a></article>)}</div>}
   {state&&section==='timeline'&&<>
    {newPosts>0&&<button type="button" className="sw-new-posts" aria-live="polite" onClick={()=>{scopeVersion.current++;pageRequest.current=false;setPageBusy(false);setVisibleCount(40);window.scrollTo(0,0);void reload()}}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>{newPosts} {t(newPosts===1?'new post':'new posts')}</button>}
    {activeFeed&&(()=>{const feed=feeds.find(f=>f.slug===activeFeed);if(!feed)return null;const author=feed.authorProfile;const key=feed.watchId?'watch:'+feed.watchId:state.sources.some(s=>s.slug===activeFeed)?'source:'+activeFeed:null;return <section className="sw-card sw-feed-profile-header"><div className="sw-feed-profile-top"><span className="sw-feed-profile-avatar">{(author?.avatar||feed.avatar)?<img src={author?.avatar||feed.avatar} alt=""/>:feed.type==='auction'?<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg>:sourceInitials(author?.nick||feed.name)}</span><div className="sw-feed-profile-identity"><h1>{author?.nick||feed.name}</h1>{author?.displayName&&author.displayName!==author.nick&&<p>{author.displayName}</p>}{author&&feed.name!==author.nick&&<small>{feed.name}</small>}<small>{t(feed.type==='auction'?'Search':feed.type==='user'?'Personal':'RSS')}</small></div>{key&&<div className="sw-followed-actions"><InterestPicker value={algorithm.priorities[feed.slug]||'normal'} name={feed.name} disabled={working} onChange={value=>setPriority(feed.slug,value)}/>{pushSettings&&<NotificationBell enabled={pushSettings.sources.includes(key)} name={feed.name} disabled={working||pushBusy} onToggle={()=>changePush(key,!pushSettings.sources.includes(key))}/>}</div>}</div>{feed.bio&&<p className="sw-feed-profile-bio">{feed.bio}</p>}{author&&<div className="sw-feed-profile-stats"><span><strong>{author.followers}</strong> {t('Followers')}</span><span><strong>{author.following}</strong> {t('Following')}</span></div>}<div className="sw-feed-profile-links">{messageStatus?.available&&feed.ownsfera&&(()=>{try{const u=new URL(feed.url);const match=/^\/social\/u\/([a-f0-9]{40})(?:\/|$)/.exec(u.pathname);return match?<button className="sw-secondary" onClick={()=>openMessages(u.origin+'/social/u/'+match[1]+'/')}>{t('Message')}</button>:null}catch{return null}})()}{author?.link&&/^https?:\/\//i.test(author.link)&&<a href={author.link} target="_blank" rel="noopener noreferrer">{t('Website')} ↗</a>}{/^https?:\/\//i.test(feed.url)&&<a href={localPublicProfile(feed.url)?profilePath(feed.url):feed.url} target={localPublicProfile(feed.url)?undefined:"_blank"} rel={localPublicProfile(feed.url)?undefined:"noopener noreferrer"}>{t(author?'Public profile':'Open')} ↗</a>}</div></section>})()}
    {(!activeFeed||stories.length>0)&&<StoryStrip feeds={stories} onStory={(f,i)=>{const first=f.items[0];if(first?.adProvider&&(first.adProvider.type==='affiliate'||state.adsEnabled)&&!first.ageRating){const path=publicationDetailPath(first.link);if(path){nav(path);return}}setViewer({feeds:stories,start:i})}} onFeed={switchFeed}/>}
    {timeline.length===0&&<div className="sw-empty">{t(!filter.feed&&!filter.auction?'Select feeds or searches to display posts':'No posts yet')}</div>}
    <div className="sw-timeline">{timeline.slice(0,visibleCount).map(({feed,item})=><ReadArticle key={feed.slug+':'+item.id} id={readKey(feed.slug,item.id)} read={!!state.read?.includes(readKey(feed.slug,item.id))} paused={!!viewer||!!sharePost||menu||!!commentTarget||publicationMenuOpen} onRead={autoMarkRead}>
     <div className="sw-entry-head"><button className="sw-avatar" onClick={()=>switchFeed(feed.slug)} aria-label={feed.name}>{feed.avatar?<img src={feed.avatar} alt="" className="sw-feed-avatar-image"/>:feed.name.slice(0,2).toUpperCase()}</button><div className="sw-entry-identity"><button className="sw-entry-author" onClick={()=>switchFeed(feed.slug)}>{feed.name||feed.handle}</button><span className="sw-entry-date">{date(item.publishedAt)}</span></div><span className="sw-tag">{feed.type==='auction'?t('Auction'):feed.type==='user'?t('Personal'):t('RSS')}</span>{feed.slug==='me'&&ownMenu(item.id,setPublicationMenuOpen)}</div>
     {feed.type==='auction'?<AuctionCarousel item={item} onShare={slide=>void openShare(slide)} renderBookmark={slide=>postBookmark(slide,feed.slug)}/>:<><AdvMedia age={item.ageRating} ai={item.aiGenerated} adv={item.adv} visual={Boolean(item.storyDesign||item.images?.length||item.image&&item.mediaKind!=='file')}>{item.storyDesign?<StoryArt design={item.storyDesign} src={item.image} video={item.mediaKind==='video'}/>:item.images?.length?<Gallery images={item.images} t={t}/>:item.image&&(item.mediaKind==='file'?<a className="sw-attachment-link" href={item.image} target="_blank" rel="noopener noreferrer"><svg className="sw-ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21 11-9 9a6 6 0 0 1-8-8L14 2a4 4 0 0 1 6 6L10 18a2 2 0 0 1-3-3l9-9"/></svg> {t('Download attachment')}</a>:item.mediaKind==='video'?<video className="sw-video" src={item.image} controls preload="metadata" playsInline/>:<a href={publicationDetailPath(item.link)||item.link||'#'} rel="noreferrer" target={publicationDetailPath(item.link)?undefined:"_blank"} onClick={e=>{const path=publicationDetailPath(item.link);if(path){e.preventDefault();nav(path)}}}><Img src={item.image} alt={item.title} wide/></a>)}</AdvMedia>
     {item.embedUrl&&<PeerTubePlayer key={item.embedUrl} url={item.embedUrl} link={item.link}/>}  
     <div className="sw-entry-body"><h2>{publicationDetailPath(item.link)?<a className="sw-post-detail-link" href={publicationDetailPath(item.link)!} onClick={e=>{if(!e.metaKey&&!e.ctrlKey){e.preventDefault();nav(publicationDetailPath(item.link)!)}}}>{item.title}</a>:item.title}</h2><p>{item.description}</p>{item.externalUrl&&<LinkPreview url={item.externalUrl} t={t} onOpen={nav}/>}<div className="sw-entry-foot">{item.type==='story'&&<span className="sw-tag">{t('Story')}</span>}<a href={publicationDetailPath(item.link)||item.link||'#'} target={publicationDetailPath(item.link)?undefined:'_blank'} rel="noreferrer" onClick={e=>{const path=publicationDetailPath(item.link);if(path&&!e.metaKey&&!e.ctrlKey){e.preventDefault();nav(path)}}}>{t('Read more')} ↗</a><ShareButton onClick={()=>void openShare(item)}/>{postBookmark(item,feed.slug)}{reactionButton(feed,item)}{commentButton(feed,item)}</div></div></>}
    </ReadArticle>)}</div>
    {(visibleCount<timeline.length||hasMore)&&<div ref={timelineEnd} className="sw-load-more"><button type="button" className="sw-secondary" disabled={pageBusy} onClick={()=>visibleCount<timeline.length?setVisibleCount(n=>n+40):void loadNext()}>{t('Load more')}</button></div>}
    {feeds.some(f=>f.error)&&<p className="sw-warning">{t('Some feeds are unavailable')}</p>}
   </>}
   {section==='create'&&alreadyFollowingNotice&&<div className="sw-info-note" role="status"><span>ℹ️</span><p>{t('You already follow this feed. To avoid a duplicate, we opened a new post with the shared link instead.')}</p><button type="button" onClick={()=>setAlreadyFollowingNotice(false)} aria-label={t('Dismiss')}>✕</button></div>}
   {state&&section==='create'&&<form className={'sw-form sw-card sw-publication-form'+(kind==='post'?' sw-post-composer':'')} onSubmit={submitPost}>
    <div className="sw-choice"><button type="button" className={kind==='post'?'selected':''} onClick={()=>changeKind('post')}>{t('Post')}</button><button type="button" className={kind==='story'?'selected':''} onClick={()=>changeKind('story')}>{t('Story')}</button></div>
    <AdvMedia age={kind==='story'||file||galleryFiles.length?ageRating:undefined} ai={aiGenerated&&Boolean(kind==='story'||file||galleryFiles.length)} adv={(adv||!!adProviderId)&&Boolean(kind==='story'||file||galleryFiles.length)} visual={true}>{kind==='story'?<StoryComposer design={storyDesign} onChange={setStoryDesign} file={file} preview={mediaPreview} onRemove={()=>{setPrimaryFile(null);setStoryDesign(old=>({...old,imageTransform:undefined}))}} t={t}/>:galleryFiles.length>0?<GalleryDraft files={galleryFiles} onChange={setGalleryFiles} onEdit={index=>setPhotoToEdit({file:galleryFiles[index],target:'gallery',index})} prepare={preparePhoto} t={t}/>:file&&<div className="sw-editor-preview">
     {previewBusy?<div className="sw-preview-loading" role="status">{t('Preparing attachment…')}</div>:preparedFile&&!preparedFile.type.startsWith('image/')&&!preparedFile.type.startsWith('video/')?<div className="sw-shared-document"><strong><svg className="sw-ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21 11-9 9a6 6 0 0 1-8-8L14 2a4 4 0 0 1 6 6L10 18a2 2 0 0 1-3-3l9-9"/></svg> {preparedFile.name}</strong><span>{(preparedFile.size/1048576).toFixed(1)} MB</span></div>:mediaPreview&&(preparedFile?.type.startsWith('video/')?<video src={mediaPreview} controls playsInline preload="metadata"/>:<img src={mediaPreview} alt={t('Selected photo preview')} onError={()=>{setError(t('Unable to display this photo. Please select another image.'));setMediaPreview(null);setPreparedFile(null)}}/>)}
     <button type="button" className="sw-preview-remove" onClick={()=>setFile(null)} aria-label={t('Remove photo')} title={t('Remove photo')}>✕</button>
     {!previewBusy&&preparedFile?.type.startsWith('image/')&&<button type="button" className="sw-preview-edit" onClick={()=>setPhotoToEdit({file:preparedFile,target:'post'})}>{t('Edit photo')}</button>}
    </div>}</AdvMedia>
    
    <label className="sw-publication-message">{t('Your message')}<textarea ref={messageInput} value={content} maxLength={5000} rows={6} onChange={e=>setContent(e.target.value)} placeholder={t('What would you like to share?')}/></label>
    <label>{t('Link URL')}<input type="url" value={link} onChange={e=>setLink(e.target.value)} placeholder="https://…"/></label>
    {link&&<LinkPreview url={link} t={t}/>}
    <label>{t('Title')}<input maxLength={200} value={title} onChange={e=>setTitle(e.target.value)} placeholder={t('Optional title')}/></label>
    <fieldset className="sw-publication-labels"><legend>{t('Labels')}</legend><div className="sw-label-options"><label className="sw-adv-option"><input type="checkbox" checked={adv||!!adProviderId} disabled={!!adProviderId} onChange={e=>setAdv(e.target.checked)}/><span>ADV</span></label><label className="sw-adv-option"><input type="checkbox" checked={aiGenerated} onChange={e=>setAiGenerated(e.target.checked)}/><span>AI Generated</span></label>{([13,16,18] as const).map(age=><label className="sw-adv-option" key={age}><input type="checkbox" checked={ageRating===age} onChange={e=>setAgeRating(e.target.checked?age:undefined)}/><span>{age}+</span></label>)}</div></fieldset>
    <label>{t('Ad provider')}<select value={adProviderId} onChange={e=>setAdProviderId(e.target.value)}><option value="">{t('None')}</option>{(state.adProviders||[]).map(p=><option key={p.id} value={p.id}>{p.name} · {p.type==='adsense'?'Google AdSense':'Affiliate'}</option>)}</select></label>
    <div className={"sw-camera-controls"+(kind==='post'?' sw-camera-controls-files':'')}>
     <input ref={cameraInput} className="sw-file-hidden" type="file" accept="image/*" capture="environment" aria-label={t('Take a photo')} onChange={e=>{chooseFiles(Array.from(e.target.files||[]));e.target.value=''}}/>
     <input ref={videoCameraInput} className="sw-file-hidden" type="file" accept="video/mp4,video/webm" capture="environment" onChange={e=>{chooseFiles(Array.from(e.target.files||[]));e.target.value=''}}/>
     <input ref={libraryInput} className="sw-file-hidden" type="file" multiple={kind==='post'} accept="image/*,video/*" aria-label={t('Gallery')} onChange={e=>{chooseFiles(Array.from(e.target.files||[]));e.target.value=''}}/>
     {kind==='post'&&<input ref={documentInput} className="sw-file-hidden" type="file" accept="application/pdf,text/plain,application/zip,.docx,.xlsx" aria-label={t('Files')} onChange={e=>{chooseFiles(Array.from(e.target.files||[]));e.target.value=''}}/>}
     <button type="button" className="sw-primary" onClick={()=>cameraInput.current?.click()} aria-label={t('Take a photo')} title={t('Take a photo')}><svg className="sw-ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/></svg> {t('Photo')}</button>
     <button type="button" className="sw-secondary" onClick={()=>videoCameraInput.current?.click()} aria-label={t('Record video')} title={t('Record video')}><svg className="sw-ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4"/></svg> {t('Video')}</button>
     <button type="button" className="sw-secondary" onClick={()=>libraryInput.current?.click()}><svg aria-hidden="true" focusable="false" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m3 17 5.2-5.2a2 2 0 0 1 2.8 0L13 13.8l1.5-1.5a2 2 0 0 1 2.8 0L21 16"/></svg>{t('Gallery')}</button>
     {kind==='post'&&<button type="button" className="sw-secondary" onClick={()=>documentInput.current?.click()} aria-label={t('Files')} title={t('Files')}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21 11-9 9a6 6 0 0 1-8-8L14 2a4 4 0 0 1 6 6L10 18a2 2 0 0 1-3-3l9-9"/></svg>{t('Files')}</button>}
    </div>
    <p className="sw-hint">{t('Up to 15 MB. Images are converted to WebP.')}</p>
    
    <p className="sw-hint">{t('Your posts and stories will be published to your personal RSS feed.')}</p>
    <button className="sw-primary sw-publication-publish" disabled={working||previewBusy||(!!file&&!preparedFile)||(!title.trim()&&!content.trim()&&!file&&!link.trim()&&!(kind==='story'&&storyDesign.layers.some(l=>l.text.trim())))}>{working?t('Publishing…'):t('Publish')}</button>
   </form>}
   {state&&section==='follow'&&<form className="sw-form sw-card" onSubmit={e=>{e.preventDefault();if(!working)void followLink(url,sharedChoice?.url===url?sharedChoice.note:'',sourceName)}}>
     <p className="sw-supported-intro">{t('Paste a feed, website, profile or Vinted search URL. ownsfera will choose the right action.')}</p>
     <label>{t('Feed or search URL')}<input type="text" inputMode="url" required value={url} onChange={e=>{setUrl(e.target.value);setCandidates([]);setSharedChoice(null)}} placeholder="https://example.com"/></label>
     <p className="sw-hint">{t('Examples: Substack, Bluesky, Mastodon, YouTube, PeerTube, Spotify or Apple Podcasts show links, podcast RSS, or a website. Amazon Music podcasts need their original public RSS.')}</p>
     <label>{t('Display name (optional)')}<input value={sourceName} onChange={e=>setSourceName(e.target.value)} maxLength={100}/></label>
     <button className="sw-primary" disabled={working}>{working?t('Following…'):t('Follow')}</button>
     {sharedChoice&&<div className="sw-share-decision" role="status">
      <p>{sharedChoice.reason==='uncertain'?t('I could not confirm whether this website has a feed. Would you like to try following it or create a post?'):t('This link may be both a source to follow and a post to share. What would you like to do?')}</p>
      <button type="button" className="sw-secondary" onClick={()=>{setKind('post');setAdv(false);setAiGenerated(false);setAgeRating(undefined);setAdProviderId('');setTitle('');setContent(sharedChoice.note);setFile(null);setLink(sharedChoice.url);setSharedChoice(null);setCandidates([]);nav('/social/create')}}>{t('Create post with this link')}</button>
      {sharedChoice.reason==='uncertain'&&<p className="sw-hint">{t('You can also try the Follow button above to search again.')}</p>}
     </div>}
     {candidates.length>0&&<div className="sw-candidates"><p>{t('Feed found. Choose one to follow:')}</p>{candidates.map(c=><button type="button" key={c.url} onClick={()=>void doAction(async()=>{
      await api('sources','POST',{url:c.url,name:sourceName||c.name});setUrl('');setSourceName('');setCandidates([]);nav('/social');
     })}><span><strong>{c.name}</strong><small>{c.url}</small></span><span>{t('Follow')}</span></button>)}</div>}
   </form>}
   {state&&section==='me'&&<>
    <div className="sw-profile sw-card"><button type="button" className="sw-profile-avatar sw-avatar-button" aria-label={t('Change profile photo')} title={t('Change profile photo')} onClick={()=>avatarInput.current?.click()}>{state.profile.avatar?<img src={state.profile.avatar} alt={t('Profile photo')}/>:state.profile.nick.slice(0,2).toUpperCase()}</button><div className="sw-profile-details"><div className="sw-profile-title"><h2>{state.profile.nick}</h2></div><p>{state.profile.bio||t('Your public microblog profile')}</p><div className="sw-profile-links"><a href={profilePath(state.publicUrl)}>{t('Public profile')} ↗</a><button type="button" className="sw-profile-edit-link" aria-expanded={editingProfile} onClick={()=>{if(!editingProfile)setProfileCommentDraft(commentPolicy(state.commentPolicy));setEditingProfile(v=>!v)}}>{t('Edit')}</button><button type="button" className="sw-profile-edit-link" onClick={()=>setShowProfileQr(true)}>{t('QRcode')}</button></div><div className="sw-feedlinks"><a href={state.publicUrl+'rss.xml'} target="_blank" rel="noreferrer">RSS</a><a href={state.publicUrl+'atom.xml'} target="_blank" rel="noreferrer">Atom</a><a href={state.publicUrl+'feed.json'} target="_blank" rel="noreferrer">JSON Feed</a></div></div></div>
    <SocialCounters key={state.publicUrl} initial={state.stats} refresh={reload}/>
    {editingProfile&&<form className="sw-form sw-card sw-profile-editor" onSubmit={e=>{e.preventDefault();void doAction(async()=>{await api('profile','PUT',{nick,bio,link:homepage,displayName:nick});const current=commentPolicy(state.commentPolicy);if(current.disabled!==profileCommentDraft.disabled||current.anonymousBlocked!==profileCommentDraft.anonymousBlocked||!!current.reactionsDisabled!==!!profileCommentDraft.reactionsDisabled)await api('comment-policy','PUT',profileCommentDraft);setEditingProfile(false)})}}>
      <h2>{t('Edit profile')}</h2><button className="sw-secondary" type="button" onClick={()=>avatarInput.current?.click()}>{t('Choose profile photo')}</button><label>{t('Nickname')}<input value={nick} maxLength={60} onChange={e=>setNick(e.target.value)} required/></label><label>{t('Biography')}<textarea rows={3} value={bio} maxLength={500} onChange={e=>setBio(e.target.value)}/></label><label>{t('Website')}<input type="url" value={homepage} onChange={e=>setHomepage(e.target.value)}/></label><fieldset className="sw-comment-settings sw-profile-comment-settings"><legend>{t('Interactions')}</legend><label><input type="checkbox" checked={!!profileCommentDraft.disabled} disabled={working} onChange={e=>setProfileCommentDraft(d=>({...d,disabled:e.target.checked}))}/>{t('Disable comments')}</label><label><input type="checkbox" checked={!!profileCommentDraft.anonymousBlocked} disabled={working} onChange={e=>setProfileCommentDraft(d=>({...d,anonymousBlocked:e.target.checked}))}/>{t('Block anonymous comments')}</label><label><input type="checkbox" checked={!!profileCommentDraft.reactionsDisabled} disabled={working} onChange={e=>setProfileCommentDraft(d=>({...d,reactionsDisabled:e.target.checked}))}/>{t('Disable reactions')}</label><p>{t('Applies to all your posts and stories')}</p></fieldset><div className="sw-profile-editor-actions"><button type="button" className="sw-secondary" onClick={()=>{setNick(state.profile.nick);setBio(state.profile.bio);setHomepage(state.profile.link);setEditingProfile(false)}}>{t('Cancel')}</button><button className="sw-primary" disabled={working}>{t('Save profile')}</button></div>
    </form>}
    <div className="sw-row-between"><h2>{t('Your publications')}</h2><button className="sw-primary" onClick={()=>setCreatePicker(true)}><svg className="sw-ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg> {t('Create')}</button></div>
    {<div className="sw-profile-publication-tabs" role="group" aria-label={t('Your publications')}><button type="button" className={publicationTab==='post'?'selected':''} aria-pressed={publicationTab==='post'} onClick={()=>setPublicationTab('post')}>{t('Posts')}</button><button type="button" className={publicationTab==='story'?'selected':''} aria-pressed={publicationTab==='story'} onClick={()=>setPublicationTab('story')}>{t('Stories')}</button></div>}
    {!myPublications.length&&<p className="sw-empty">{t(publicationTab==='story'?'No stories yet':'No posts yet')}</p>}
    {myPublications.map(p=><article className="sw-my-post sw-card sw-click-post" key={p.id} onClick={e=>{if((e.target as HTMLElement).closest("button,a,video,input,textarea"))return;const path=publicationDetailPath(new URL("post/"+p.id,state.publicUrl).href);if(path)nav(path)}}><div className="sw-row-between"><span className="sw-tag">{p.type==='story'?t('Story'):t('Post')} · {date(p.createdAt)}</span><button type="button" className="sw-post-delete-x" aria-label={t('Delete')} title={t('Delete')} onClick={()=>{if(window.confirm(t('Delete this publication?')))void doAction(()=>api('posts/'+p.id,'DELETE'))}}>×</button></div><h3><a className="sw-post-detail-link" href={publicationDetailPath(new URL('post/'+p.id,state.publicUrl).href)||new URL('post/'+p.id,state.publicUrl).href} onClick={e=>{const path=publicationDetailPath(new URL('post/'+p.id,state.publicUrl).href);if(path&&!e.metaKey&&!e.ctrlKey){e.preventDefault();nav(path)}}}>{p.title||t('Post')}</a></h3><AdvMedia age={p.ageRating} ai={p.aiGenerated} adv={p.adv} visual={Boolean(p.storyDesign||p.images?.length||p.image&&p.mediaKind!=='file')}>{p.storyDesign?<StoryArt design={p.storyDesign} src={p.image} video={p.mediaKind==='video'}/>:p.images?.length?<Gallery images={p.images} t={t}/>:p.image&&(p.mediaKind==='file'?<a className="sw-attachment-link" href={p.image} target="_blank" rel="noopener noreferrer"><svg className="sw-ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21 11-9 9a6 6 0 0 1-8-8L14 2a4 4 0 0 1 6 6L10 18a2 2 0 0 1-3-3l9-9"/></svg> {t('Download attachment')}</a>:p.mediaKind==='video'?<video className="sw-video" src={p.image} controls preload="metadata"/>:<Img src={p.image} alt={p.title||'Photo'} wide/>)}</AdvMedia><p>{p.text}</p>{p.link&&<LinkPreview url={p.link} t={t}/>}<div className="sw-read-action">{!window.__VW_GUEST_MODE__&&<ReactionButton post={new URL('post/'+p.id,state.publicUrl).href} api={api} t={t}/>}<CommentButton t={t} count={commentCounts[new URL('post/'+p.id,state.publicUrl).href]} onClick={()=>setCommentTarget({post:new URL('post/'+p.id,state.publicUrl).href,readOnly:false,title:p.title})}/><ShareButton onClick={()=>void openShare({title:p.title||p.text.slice(0,90)||t('Post'),link:new URL('post/'+encodeURIComponent(p.id),state.publicUrl).href,image:p.image})}/></div></article>)}
   </>}
   {section==='preferences'&&<div className="sw-preferences-list">
    {!window.__VW_DEMO__&&!window.__VW_GUEST_MODE__&&<button type="button" className="sw-create-option sw-preference-option" onClick={()=>nav('/social/settings/federation')}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6z"/><path d="m9 12 2 2 4-4"/></svg></span><strong>{t('Federation security')}</strong><svg className="sw-preference-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>}
    {!window.__VW_GUEST_MODE__&&<button type="button" className="sw-create-option sw-preference-option" onClick={()=>nav('/social/settings/notifications')}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg></span><strong>{t('Notifications')}</strong><svg className="sw-preference-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>}
    <button type="button" className="sw-create-option sw-preference-option" onClick={()=>nav('/social/settings/blacklist')}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4l16 16"/><circle cx="12" cy="12" r="9"/></svg></span><strong>{t('Blacklist')}</strong><svg className="sw-preference-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
    <button type="button" className="sw-create-option sw-preference-option" onClick={()=>nav('/social/settings/algorithm')}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/></svg></span><strong>{t('My algorithm')}</strong><svg className="sw-preference-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
    {!window.__VW_DEMO__&&<button type="button" className="sw-create-option sw-preference-option" onClick={()=>nav('/social/settings/advertising')}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9v6h4l12 5V4L7 9H3zM7 15l2 5"/></svg></span><strong>{t('Advertising')}</strong><svg className="sw-preference-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>}
    {(window as Window & {__VW_INSTANCE_ADMIN__?:boolean}).__VW_INSTANCE_ADMIN__&&<button type="button" className="sw-create-option sw-preference-option" onClick={()=>nav('/social/settings/system')}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 15h10M7 9h.01M7 15h.01"/></svg></span><strong>{t('System')}</strong><svg className="sw-preference-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>}
   </div>}
   {section==='health'&&((window as Window & {__VW_INSTANCE_ADMIN__?:boolean}).__VW_INSTANCE_ADMIN__?<><SystemHealth t={t}/><FederationKeySettings admin/></>:<p role="alert">{t('Instance administrator required')}</p>)}
   {section==='federation'&&!window.__VW_DEMO__&&!window.__VW_GUEST_MODE__&&<FederationKeySettings key={window.__VW_ACCOUNT_ID__}/>}
   {section==='devices'&&!window.__VW_RESTRICTED__&&<Devices t={t}/>}
   {section==='family'&&<FamilySettings t={t}/>}
   {section==='push-settings'&&!window.__VW_GUEST_MODE__&&<PushControls api={api} t={t} settings={pushSettings} onChange={setPushSettings}/>}
   {section==='blacklist'&&<Blacklist t={t}/>}
   {state&&section==='advertising'&&<>{state.canManageAds&&<AdSensePlatformSettings refresh={reload}/>}<AdvertisingSettings providers={state.adProviders||[]} profileProvider={state.profileAdProviderId} enabled={!!state.adsEnabled} refresh={reload}/></>}
   {state&&section==='algorithm'&&<div className="sw-card sw-algorithm">
    <p>{t('Choose how your timeline is organized. Settings are saved to your account.')}</p>
    <label>{t('Order')}<select disabled={working} value={algorithm.order} onChange={e=>updateAlgorithm({order:e.target.value as FeedAlgorithm['order']})}><option value="chronological">{t('Newest first')}</option><option value="priority">{t('Priority first')}</option><option value="unread">{t('Unread first')}</option></select></label>
    <label className="sw-algorithm-check"><input type="checkbox" disabled={working} checked={algorithm.balance} onChange={e=>updateAlgorithm({balance:e.target.checked})}/><span>{t('Balance sources')}<small>{t('Avoid too many consecutive posts from one source.')}</small></span></label>
    <label>{t('Source diversity')}<select disabled={working} value={algorithm.diversity} onChange={e=>updateAlgorithm({diversity:Number(e.target.value) as FeedAlgorithm['diversity']})}>{[0,25,50,75,100].map(n=><option key={n} value={n}>{n===0?t('Off'):n+'%'}</option>)}</select><small>{t('Higher values look further back for a different source.')}</small></label>
    <label>{t('Read posts')}<select disabled={working} value={algorithm.read} onChange={e=>updateAlgorithm({read:e.target.value as FeedAlgorithm['read']})}><option value="show">{t('Show')}</option><option value="last">{t('Move to bottom')}</option><option value="hide">{t('Hide')}</option></select></label>
    <p>{t('Posts are marked as read after five seconds on screen. Choose Show to see them again.')}</p>
    <p>{t('Set source and search priorities in Followed.')}</p><button className="sw-secondary" onClick={()=>nav('/social/settings')}>{t('Followed')}</button>
    <button className="sw-secondary" disabled={working} onClick={()=>{if(window.confirm(t('Reset algorithm settings?')))saveAlgorithm(defaultAlgorithm())}}>{t('Reset settings')}</button>
   </div>}
   {state&&section==='settings'&&<>
    <FollowedList heading="Ownsfera users" searchLabel="Search ownsfera users" empty="No followed ownsfera users yet" working={working||pushBusy} onBlacklist={blacklistEditable?url=>void doAction(()=>blacklistRequest('/api/blacklist','POST',{rule:url})):undefined} rows={state.sources.filter(s=>s.type==='user'||s.ownsfera).map(s=>{const feed=state.feeds.find(f=>f.slug===s.slug);return {id:s.slug,local:s.type==='user',notify:pushSettings?.sources.includes('source:'+s.slug),name:s.name,url:s.url,extra:[s.handle,s.bio].join(' '),last:feed?.checkedAt,next:feed?.expires?date(new Date(Math.max(Date.now(),feed.expires)).toISOString())+ (feed.expires<=Date.now()?' · '+t('On next refresh'):''):feed?.checkedAt?t('On next refresh'):undefined,error:feed?.error,priority:algorithm.priorities[s.slug]||'normal'}})} onNotify={pushSettings?(id,enabled)=>changePush('source:'+id,enabled):undefined} onPriority={setPriority} onEdit={(id,name)=>void doAction(()=>api('sources/'+id,'PATCH',{name}))} onRemove={id=>void doAction(()=>api('sources/'+id,'DELETE'))}/>
    <FollowedList heading="Other sources" searchLabel="Search followed sources" empty="You are not following any feeds yet. Use + to add one." working={working||pushBusy} onBlacklist={blacklistEditable?url=>void doAction(()=>blacklistRequest('/api/blacklist','POST',{rule:url})):undefined} rows={state.sources.filter(s=>s.type!=='user'&&!s.ownsfera).map(s=>{const feed=state.feeds.find(f=>f.slug===s.slug);return {id:s.slug,notify:pushSettings?.sources.includes('source:'+s.slug),name:s.name,url:s.url,extra:[s.handle,s.bio].join(' '),last:feed?.checkedAt,next:feed?.expires?date(new Date(Math.max(Date.now(),feed.expires)).toISOString())+ (feed.expires<=Date.now()?' · '+t('On next refresh'):''):feed?.checkedAt?t('On next refresh'):undefined,error:feed?.error,priority:algorithm.priorities[s.slug]||'normal'}})} onNotify={pushSettings?(id,enabled)=>changePush('source:'+id,enabled):undefined} onPriority={setPriority} onEdit={(id,name)=>void doAction(()=>api('sources/'+id,'PATCH',{name}))} onRemove={id=>void doAction(()=>api('sources/'+id,'DELETE'))}/>
    <FollowedList heading="Followed searches" searchLabel="Search followed searches" empty="No followed searches yet" working={working||pushBusy} onBlacklist={blacklistEditable?url=>void doAction(()=>blacklistRequest('/api/blacklist','POST',{rule:url})):undefined} rows={followedWatches.map(w=>({id:w.id,notify:pushSettings?.sources.includes('watch:'+w.id),name:w.name,url:w.url,last:w.lastChecked,next:typeof w.estimatedNextFetchMinutes==='number'?date(new Date(Date.now()+w.estimatedNextFetchMinutes*60000).toISOString()):undefined,error:w.error,priority:algorithm.priorities[state.feeds.find(f=>f.watchId===w.id)?.slug||'']||'normal'}))} onNotify={pushSettings?(id,enabled)=>changePush('watch:'+id,enabled):undefined} onPriority={(id,value)=>{const slug=state.feeds.find(f=>f.watchId===id)?.slug;if(slug)setPriority(slug,value)}} onEdit={(id,name)=>void doAction(async()=>{await watchApi('watches/'+id,'PATCH',{name});await reloadWatches()})} onRemove={id=>void doAction(async()=>{await watchApi('watches/'+id,'DELETE');await reloadWatches()})}/>
   </>}
  </main>
  <input ref={avatarInput} className="sw-file-hidden" type="file" accept="image/*" aria-label={t('Choose profile photo')} onChange={e=>{selectAvatar(e.target.files?.[0]||null);e.target.value=''}}/>
  {photoToEdit&&<PhotoEditor key={photoToEdit.target+photoToEdit.file.name+photoToEdit.file.lastModified} file={photoToEdit.file} avatar={photoToEdit.target==='avatar'} onCancel={()=>setPhotoToEdit(null)} onApply={edited=>{
   if(photoToEdit.target==='avatar'){void saveAvatar(edited)}
   else if(photoToEdit.target==='gallery'){setGalleryFiles(galleryFiles.map((f,i)=>i===photoToEdit.index?edited:f));setPhotoToEdit(null)}
   else{setPrimaryFile(edited);setPhotoToEdit(null);requestAnimationFrame(()=>messageInput.current?.focus())}
  }}/>}
  {avatarSaving&&<p className="sw-avatar-saving" role="status">{t('Saving profile photo…')}</p>}
  {showProfileQr&&state&&<ProfileQr url={state.publicUrl} onClose={()=>setShowProfileQr(false)} t={t}/>}
  {showScanner&&<QrScanner onClose={()=>setShowScanner(false)} onFollow={link=>{setShowScanner(false);nav('/social/follow?add='+encodeURIComponent(link))}} t={t}/>}
  {createPicker&&<div className="sw-create-overlay" role="presentation" onPointerDown={e=>{if(e.target===e.currentTarget)e.preventDefault()}} onClick={e=>{if(e.target===e.currentTarget){e.preventDefault();e.stopPropagation();setCreatePicker(false)}}}>
    <div ref={createDialog} className="sw-create-dialog" role="dialog" aria-modal="true" aria-labelledby="sw-create-title" onKeyDown={e=>{if(e.key==='Escape')setCreatePicker(false)}}>
     <div className="sw-row-between"><h2 id="sw-create-title">{t('What would you like to do?')}</h2><button className="sw-create-close" onClick={()=>setCreatePicker(false)} aria-label={t('Close')}>✕</button></div>
     <button className="sw-create-option" onClick={()=>startPost('post')}><span className="sw-create-option-icon"><svg className="sw-ui-icon" viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z"/></svg></span><span><strong>{t('New post')}</strong><small>{t('Write a message for your feed')}</small></span></button>
     <button className="sw-create-option" onClick={()=>startPost('story')}><span className="sw-create-option-icon"><svg className="sw-ui-icon" viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="3"/><path d="M8 5h8M8 19h8"/><circle cx="12" cy="11" r="2"/></svg></span><span><strong>{t('New story')}</strong><small>{t('Share a moment with your followers')}</small></span></button>
     <button className="sw-create-option" onClick={()=>nav('/social/follow')}><span className="sw-create-option-icon"><svg className="sw-ui-icon" viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="5" cy="19" r="1.5" fill="currentColor" stroke="none"/><path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/></svg></span><span><strong>{t('Follow a new feed or search')}</strong><small>{t('Enter a feed or Vinted search URL')}</small></span></button>
     <button className="sw-create-option" onClick={()=>{setCreatePicker(false);setShowScanner(true)}}><span className="sw-create-option-icon"><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 11h3v3H8zM15 11h2v2h-2zM15 16h2"/></svg></span><span><strong>{t('Scan QR code')}</strong><small>{t('Follow a link using your camera')}</small></span></button>
    </div>
   </div>}
  {sharePost&&<ShareDialog post={sharePost} close={()=>setSharePost(null)} onCreate={kind=>shareOnSecondWatch(sharePost,kind)} onChat={messageStatus?.available?()=>{setChatShare(sharePost);setSharePost(null)}:undefined}/>}
  {chatShare&&<ShareToChat post={chatShare} api={api} t={t} familyOnly={!!messageStatus?.familyOnly} close={()=>setChatShare(null)} onSent={peer=>{setChatShare(null);openMessages(peer)}}/>}
  {viewer!==null&&<StoryScreen feeds={viewer.feeds} feedStart={viewer.start} close={()=>setViewer(null)} markSeen={markSeen} openFeed={switchFeed} openPublication={nav} commentsOpen={!!commentTarget} renderComments={(feed,item,onOpen)=><>{reactionButton(feed,item,onOpen)}{commentButton(feed,item)}</>} renderMenu={ownMenu}/>}
  {commentTarget&&state&&<CommentsPanel key={commentTarget.post||commentTarget.feed+':'+commentTarget.item} target={commentTarget} api={api} profile={state.publicUrl} close={()=>setCommentTarget(null)} t={t} onCount={count=>setCommentCounts(old=>({...old,[commentTarget.post||commentTarget.feed+':'+commentTarget.item]:count}))}/>}
  <footer className="sw-footer">{t('ownsfera is an independent service. Social content belongs to its authors. Not affiliated with third-party brands or websites')}</footer>
 </div>;
}
const root=document.getElementById('social-root');
if(root)createRoot(root).render(<App/>);

const publicStoriesRoot=document.getElementById('public-stories-root');
if(publicStoriesRoot){try{const data=document.getElementById('public-stories-data');if(data?.textContent){const feed=JSON.parse(data.textContent) as Feed;if(feed.items.length)createRoot(publicStoriesRoot).render(<PublicStories feed={feed}/>)}}catch(error){console.warn('Public stories unavailable',error)}}
