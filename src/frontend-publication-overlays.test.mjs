import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SharingOverlays} from '../social/app/sharing-overlays.tsx';
import {PublicationOverlays} from '../social/app/publication-overlays.tsx';
const h=React.createElement;
const noop=()=>{};
test('sharing overlays render only active dialogs and preserve chat permission',()=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'window');
 Object.defineProperty(globalThis,'window',{configurable:true,value:{location:{origin:'https://instance.example'},__VW_GUEST_MODE__:true}});
 try{
 const props={sharePost:null,chatShare:null,messagingAvailable:false,familyOnly:false,closeShare:noop,closeChat:noop,create:noop,shareToChat:noop,onSent:noop};
 assert.equal(renderToStaticMarkup(h(SharingOverlays,props)),'');
 const post={title:'Example',url:'https://example.org/post',image:null};
 const plain=renderToStaticMarkup(h(SharingOverlays,{...props,sharePost:post}));
 assert.match(plain,/Example|example.org/);
 const enabled=renderToStaticMarkup(h(SharingOverlays,{...props,sharePost:post,messagingAvailable:true}));
 assert.notEqual(enabled,plain);
 }finally{if(old)Object.defineProperty(globalThis,'window',old);else Reflect.deleteProperty(globalThis,'window')}
});
test('publication overlays remain empty without a viewer or comments target',()=>{
 const props={viewer:null,commentTarget:null,publicUrl:undefined,closeViewer:noop,markSeen:noop,switchFeed:noop,nav:noop,reactionButton:noop,commentButton:noop,ownMenu:noop,closeComments:noop,onCount:noop};
 assert.equal(renderToStaticMarkup(h(PublicationOverlays,props)),'');
 assert.equal(renderToStaticMarkup(h(PublicationOverlays,{...props,commentTarget:{post:'https://example.org/post',readOnly:false,title:'Post'}})),'');
});
