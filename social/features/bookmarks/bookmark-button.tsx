import React from 'react';
import {t} from '../../shared/i18n';
export function BookmarkButton({saved,busy,onClick}:{saved:boolean;busy:boolean;onClick:()=>void}){
 const label=t(saved?'Remove bookmark':'Add bookmark');
 return <button type="button" className="sw-share-button" disabled={busy} aria-label={label} aria-pressed={saved} title={label} onClick={onClick}><svg width="20" height="20" viewBox="0 0 24 24" fill={saved?'currentColor':'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg></button>
}
