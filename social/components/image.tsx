import React,{useState,useEffect} from 'react';
import {privateImage} from '../shared/navigation';
export function Img({src,alt,wide=false,fallback,blankOnError=false}:{src?:string|null;alt:string;wide?:boolean;fallback?:string;blankOnError?:boolean}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[src]);
 return src&&!failed?<img className={wide?'sw-image wide':'sw-image'} src={privateImage(src)} alt={alt} loading="lazy" onError={()=>setFailed(true)}/>:blankOnError?null:<div className={(wide?'sw-image missing wide':'sw-image missing')+(fallback?' sw-source-initials':'')} aria-label={alt}>{fallback||'▧'}</div>;
}
