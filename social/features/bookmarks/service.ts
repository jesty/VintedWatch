import type {Bookmark} from '../../../src/bookmarks.js';
import {api} from '../../api/client.js';

export async function fetchBookmarks(){
 const result=await api<{bookmarks:Bookmark[]}>('bookmarks');
 return result.bookmarks;
}
export async function toggleBookmark(bookmarks:Bookmark[],kind:Bookmark['kind'],url:string,input:object){
 const saved=bookmarks.find(b=>b.kind===kind&&b.url===url);
 if(saved)await api('bookmarks/'+saved.id,'DELETE');
 else await api('bookmarks','POST',{kind,...input});
 return fetchBookmarks();
}
