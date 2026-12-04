import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToString} from 'react-dom/server';
import {useBookmarks} from '../social/features/bookmarks/use-bookmarks.ts';
import {BookmarkButton} from '../social/features/bookmarks/bookmark-button.tsx';
test('bookmark UI starts empty and renders saved and unsaved controls',()=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'window');
 Object.defineProperty(globalThis,'window',{configurable:true,value:{}});
 function Probe(){
  const {bookmarks,bookmarkBusy,bookmarkError}=useBookmarks();
  return React.createElement('div',null,bookmarks.length+':'+bookmarkBusy+':'+bookmarkError,React.createElement(BookmarkButton,{saved:false,busy:false,onClick:()=>{}}),React.createElement(BookmarkButton,{saved:true,busy:true,onClick:()=>{}}));
 }
 try{const html=renderToString(React.createElement(Probe));assert.match(html,/0:false:/);assert.match(html,/aria-pressed="false"/);assert.match(html,/aria-pressed="true"/);assert.match(html,/disabled=""/)}
 finally{if(old)Object.defineProperty(globalThis,'window',old);else Reflect.deleteProperty(globalThis,'window')}
});
