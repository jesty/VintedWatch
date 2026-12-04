import React,{useState,useRef} from 'react';
import type {Entry} from '../../model/types';
import {Img} from '../../components/image';
import {ShareButton} from '../sharing/share-dialog';
import {t} from '../../shared/i18n';
export function AuctionCarousel({item,onShare,renderBookmark}:{item:Entry;onShare:(item:Entry)=>void;renderBookmark:(item:Entry)=>React.ReactNode}){
 const slides=item.slides||[item];
 const rail=useRef<HTMLDivElement>(null);
 const [index,setIndex]=useState(0);
 const move=(n:number)=>{const el=rail.current;if(el)el.scrollTo({left:el.clientWidth*n,behavior:'smooth'})};
 return <div className="sw-auction-carousel"><div className="sw-auction-rail" ref={rail} onScroll={e=>{const el=e.currentTarget;setIndex(Math.max(0,Math.min(slides.length-1,Math.round(el.scrollLeft/(el.clientWidth||1)))))}}>{slides.map(slide=><div className="sw-auction-slide" key={slide.id}>{slide.image&&<a href={slide.link} target="_blank" rel="noreferrer"><Img src={slide.image} alt={slide.title} wide/></a>}<div className="sw-entry-body"><h2>{slide.title}</h2><p>{slide.description}</p><div className="sw-entry-foot"><a href={slide.link} target="_blank" rel="noreferrer">{t('Read more')} ↗</a><ShareButton onClick={()=>onShare(slide)}/>{renderBookmark(slide)}</div></div></div>)}</div>{slides.length>1&&<div className="sw-auction-controls"><button type="button" disabled={index===0} onClick={()=>move(index-1)} aria-label={t('Previous')}>‹</button><span aria-live="polite">{index+1} / {slides.length}</span><button type="button" disabled={index===slides.length-1} onClick={()=>move(index+1)} aria-label={t('Next')}>›</button></div>}</div>;
}
