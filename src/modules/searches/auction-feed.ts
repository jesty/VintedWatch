import {createHash} from 'node:crypto';
import type {Watch} from './model.js';
import {canonicalSearchUrl} from '../../urls.js';

export type AuctionSlide={id:string;title:string;description:string;image:string|null;link:string;publishedAt:string};
export type AuctionEntry=AuctionSlide & {slides:AuctionSlide[]};
export type AuctionFeed={slug:string;name:string;handle:string;bio:string;url:string;type:'auction';watchId:string;items:AuctionEntry[]};
const hash=(value:string)=>createHash('sha256').update(value).digest('hex').slice(0,32);

/** Only pass watches belonging to the authenticated account. Never publish these as RSS. */
export function auctionFeeds(watches:Watch[]):AuctionFeed[]{
 const byUrl=new Map<string,AuctionFeed>();
 for(const watch of watches){
  const url=canonicalSearchUrl(watch.url);
  if(byUrl.has(url))continue;
  const slug='auction-'+hash(url);
  const batches=new Map<string,AuctionSlide[]>();
  const seen=new Set<string>();
  for(const item of watch.latest){
   if(seen.has(item.id))continue;
   seen.add(item.id);
   // Older persisted results have no scan boundary. Keep them together rather
   // than inventing individual scans from scraper timestamps.
   const batch=item.scanId||'legacy';
   const slides=batches.get(batch)||[];
   slides.push({id:item.id,title:item.title,description:item.price||'',image:item.imagePath||item.imageUrl||null,link:item.url,publishedAt:item.firstSeen});
   batches.set(batch,slides);
  }
  const items=[...batches].map(([batch,slides])=>{
   slides.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.id.localeCompare(b.id));
   return {...slides[0],id:hash(url+'\n'+batch),publishedAt:batch==='legacy'?slides[0].publishedAt:batch,slides};
  }).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
  byUrl.set(url,{slug,name:watch.name,handle:'Vinted',bio:url,url,type:'auction',watchId:watch.id,items});
 }
 return [...byUrl.values()];
}
