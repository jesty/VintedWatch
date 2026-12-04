import {useEffect,useState} from 'react';
import type {Bookmark} from '../../../src/bookmarks.js';
import {fetchBookmarks,toggleBookmark} from './service.js';

export function useBookmarks(){
 const [bookmarks,setBookmarks]=useState<Bookmark[]>([]);
 const [bookmarkBusy,setBookmarkBusy]=useState(false);
 const [bookmarkError,setBookmarkError]=useState('');
 const loadBookmarks=async()=>{setBookmarks(await fetchBookmarks())};
 useEffect(()=>{void loadBookmarks().catch(e=>setBookmarkError(e.message))},[]);
 const changeBookmark=async(kind:Bookmark['kind'],url:string,input:object)=>{
  if(bookmarkBusy)return;
  setBookmarkBusy(true);setBookmarkError('');
  try{setBookmarks(await toggleBookmark(bookmarks,kind,url,input))}
  catch(e){setBookmarkError((e as Error).message)}
  finally{setBookmarkBusy(false)}
 };
 return {bookmarks,bookmarkBusy,bookmarkError,setBookmarkError,loadBookmarks,changeBookmark};
}
