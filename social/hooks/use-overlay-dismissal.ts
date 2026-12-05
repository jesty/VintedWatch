import {useEffect,type RefObject} from 'react';
type ElementRef=RefObject<HTMLElement|null>;
type OverlayActions={menu:boolean;cameraPicker:boolean;createPicker:boolean;globalMenuRef:ElementRef;menuTrigger:ElementRef;cameraMenu:ElementRef;cameraTrigger:ElementRef;createDialog:ElementRef;createTrigger:ElementRef;setMenu:(v:boolean)=>void;setCameraPicker:(v:boolean)=>void;setCreatePicker:(v:boolean)=>void};
export function useOverlayDismissal({menu,cameraPicker,createPicker,globalMenuRef,menuTrigger,cameraMenu,cameraTrigger,createDialog,createTrigger,setMenu,setCameraPicker,setCreatePicker}:OverlayActions){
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
}
