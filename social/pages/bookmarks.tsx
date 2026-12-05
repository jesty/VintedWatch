import React from 'react';
import {t,date} from '../shared/i18n';
import {publicationDetailPath} from '../shared/navigation';
import {Img} from '../components/image';
import {BookmarkButton} from '../features/bookmarks/bookmark-button';
import type {Bookmark} from '../../src/bookmarks';
import type {Feed} from '../model/types';
type Props={bookmarks:Bookmark[];bookmarkBusy:boolean;changeBookmark:(kind:Bookmark['kind'],url:string,input:object)=>Promise<void>;feeds:Feed[];nav:(path:string)=>void};
export function BookmarksPage({bookmarks,bookmarkBusy,changeBookmark,feeds,nav}:Props){
 return <div className="sw-timeline">{!bookmarks.length&&<p className="sw-empty">{t('No bookmarks yet')}</p>}{bookmarks.map(b=><article className="sw-card" key={b.id}><div className="sw-entry-head"><div className="sw-entry-identity"><strong>{b.sourceName}</strong><small>{t('Saved')}: {date(b.savedAt)}</small></div><span className="sw-tag">{t(b.kind==='search'?'Search':'Post')}</span><BookmarkButton saved busy={bookmarkBusy} onClick={()=>void changeBookmark(b.kind,b.url,{})}/></div><h2>{b.title}</h2>{b.image&&<Img src={b.image} alt={b.title} wide/>}{b.description&&<p>{b.description}</p>}<a href={b.kind==='post'?(publicationDetailPath(b.url)||b.url):b.url} target={b.kind==='post'&&publicationDetailPath(b.url)?undefined:'_blank'} rel="noopener noreferrer" onClick={e=>{const path=b.kind==='post'?publicationDetailPath(b.url):undefined;if(path&&!e.metaKey&&!e.ctrlKey){e.preventDefault();nav(path)}else if(b.kind==='search'&&b.feedSlug&&feeds.some(f=>f.slug===b.feedSlug)){e.preventDefault();nav('/social/f/'+b.feedSlug)}}}>{t('Open')} ↗</a></article>)}</div>;
}
