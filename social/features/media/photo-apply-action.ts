import type {RefObject} from 'react';
import type {PhotoEditTarget} from './photo-editing-overlays';
type Props={photoToEdit:PhotoEditTarget|null;saveAvatar:(file:File)=>Promise<void>;galleryFiles:File[];setGalleryFiles:(files:File[])=>void;setPhotoToEdit:(v:PhotoEditTarget|null)=>void;setPrimaryFile:(file:File)=>void;messageInput:RefObject<HTMLTextAreaElement|null>};
export function photoApplyAction({photoToEdit,saveAvatar,galleryFiles,setGalleryFiles,setPhotoToEdit,setPrimaryFile,messageInput}:Props){
 return (edited:File)=>{
   if(!photoToEdit)return;
   if(photoToEdit.target==='avatar'){void saveAvatar(edited)}
   else if(photoToEdit.target==='gallery'){setGalleryFiles(galleryFiles.map((f,i)=>i===photoToEdit.index?edited:f));setPhotoToEdit(null)}
   else{setPrimaryFile(edited);setPhotoToEdit(null);requestAnimationFrame(()=>messageInput.current?.focus())}
  };
}
