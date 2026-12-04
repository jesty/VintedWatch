import {useEffect,type RefObject} from 'react';

export function subscribeMenuViewport(element:HTMLElement){
 const viewport=window.visualViewport;
 const resize=()=>{
  const bottom=(viewport?.offsetTop||0)+(viewport?.height||window.innerHeight);
  element.style.maxHeight=Math.max(0,bottom-element.getBoundingClientRect().top-12)+'px';
 };
 resize();
 window.addEventListener('resize',resize);
 viewport?.addEventListener('resize',resize);
 viewport?.addEventListener('scroll',resize);
 return ()=>{
  window.removeEventListener('resize',resize);
  viewport?.removeEventListener('resize',resize);
  viewport?.removeEventListener('scroll',resize);
 };
}
export function useMenuViewport(open:boolean,ref:RefObject<HTMLElement|null>){
 useEffect(()=>{
  if(!open||!ref.current)return;
  return subscribeMenuViewport(ref.current);
 },[open,ref]);
}
