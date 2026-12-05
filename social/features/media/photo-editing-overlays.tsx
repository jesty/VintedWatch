import React,{type RefObject} from 'react';
import PhotoEditor from '../../photo-editor';
import {t} from '../../shared/i18n';
export type PhotoEditTarget={file:File;target:'post'|'avatar'|'gallery';index?:number};
type Props={avatarInput:RefObject<HTMLInputElement|null>;selectAvatar:(file:File|null)=>void;photoToEdit:PhotoEditTarget|null;avatarSaving:boolean;cancel:()=>void;apply:(edited:File)=>void};
export function PhotoEditingOverlays({avatarInput,selectAvatar,photoToEdit,avatarSaving,cancel,apply}:Props){
 return <><input ref={avatarInput} className="sw-file-hidden" type="file" accept="image/*" aria-label={t('Choose profile photo')} onChange={e=>{selectAvatar(e.target.files?.[0]||null);e.target.value=''}}/>
  {photoToEdit&&<PhotoEditor key={photoToEdit.target+photoToEdit.file.name+photoToEdit.file.lastModified} file={photoToEdit.file} avatar={photoToEdit.target==='avatar'} onCancel={cancel} onApply={apply}/>}
  {avatarSaving&&<p className="sw-avatar-saving" role="status">{t('Saving profile photo…')}</p>}</>;
}
