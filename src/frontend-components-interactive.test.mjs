import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {act,create} from 'react-test-renderer';
import {Img} from '../social/components/image.tsx';
import {ShareDialog} from '../social/features/sharing/share-dialog.tsx';
import {StoryScreen,StoryStrip,PublicStories} from '../social/features/stories/story-viewer.tsx';

const h=React.createElement;
const item=(id,extra={})=>({id,title:'Story '+id,description:'Description',image:'https://example.com/image.jpg',link:'https://example.com/story/'+id,publishedAt:'2026-01-01',...extra});
const feed=(slug,items)=>({slug,name:slug,items});
async function fixture(fn){
 const target=new EventTarget();
 const history={state:null,pushState(state){this.state=state},back(){this.state=null;target.dispatchEvent(new Event('popstate'))}};
 const location={origin:'https://instance.example',href:'https://instance.example/social',assign(){}};
 const focus={focus(){},select(){}};
 const doc={activeElement:focus,body:{style:{overflow:'auto'}},execCommand:()=>true};
 const nav={clipboard:{writeText:async()=>{}}};
 const originals=new Map();
 for(const [key,value] of Object.entries({window:target,history,location,document:doc,navigator:nav,IS_REACT_ACT_ENVIRONMENT:true})){
  originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
  Object.defineProperty(globalThis,key,{configurable:true,value});
 }
 const roots=[];
 const mount=async(element,nodeMock=()=>focus)=>{let r;await act(async()=>{r=create(element,{createNodeMock:nodeMock})});roots.push(r);return r};
 try{await fn({mount,target,history,doc,nav,focus})}
 finally{for(const r of roots)await act(async()=>r.unmount());for(const [key,d] of originals){if(d)Object.defineProperty(globalThis,key,d);else Reflect.deleteProperty(globalThis,key)}}
}
const button=(r,label)=>r.root.findAllByType('button').find(b=>b.props['aria-label']===label||b.findAllByType('strong').some(x=>x.props.children===label)||b.props.children===label);
const click=async(r,label)=>{const b=button(r,label);assert.ok(b,label);await act(async()=>b.props.onClick())};
test('image load failure displays fallback and new source resets failure',async()=>fixture(async({mount})=>{
 const r=await mount(h(Img,{src:'https://example.com/a.jpg',alt:'Image',fallback:'IM'}));
 await act(async()=>r.root.findByType('img').props.onError());
 assert.match(JSON.stringify(r.toJSON()),/IM/);
 await act(async()=>r.update(h(Img,{src:'https://example.com/b.jpg',alt:'Image'})));
 assert.equal(r.root.findByType('img').props.src,'https://example.com/b.jpg');
}));
test('sharing supports create, chat, clipboard, fallback and native cancel',async()=>fixture(async({mount,nav,doc})=>{
 const calls=[];const post={title:'News',url:'https://example.com/',image:'https://example.com/a.jpg'};
 const r=await mount(h(ShareDialog,{post,close:()=>calls.push('close'),onCreate:k=>calls.push(k),onChat:()=>calls.push('chat')}));
 await click(r,'Create a post');await click(r,'Create a story');await click(r,'Send in chat');
 nav.share=async()=>{const e=Error('cancel');e.name='AbortError';throw e};
 await click(r,'See all');assert.ok(button(r,'See all'));
 nav.share=async()=>{throw Error('unavailable')};
 await click(r,'See all');assert.ok(button(r,'Copy text and link'));
 let copied='';nav.clipboard.writeText=async v=>{copied=v};
 await click(r,'Copy text and link');assert.match(copied,/News/);
 nav.clipboard.writeText=async()=>{throw Error('blocked')};await click(r,'Copy text and link');
 assert.match(JSON.stringify(r.toJSON()),/Copied to clipboard/);
 await click(r,'Back');nav.share=async()=>{};await click(r,'See all');
 assert.deepEqual(calls,['post','story','chat','close']);
 const dialog=r.root.findByProps({role:'dialog'});
 await act(async()=>dialog.props.onKeyDown({key:'Escape'}));assert.equal(calls.at(-1),'close');
}));
test('story viewer navigates between stories and sources, marks seen and handles swipe',async()=>fixture(async({mount,target})=>{
 const seen=[],closed=[],opened=[];
 const feeds=[feed('first',[item('1'),item('2'),item('3'),item('4')]),feed('second',[item('5',{adv:true,aiGenerated:true,ageRating:16})])];
 const r=await mount(h(StoryScreen,{feeds,feedStart:0,close:()=>closed.push(true),markSeen:v=>seen.push(...v),openFeed:v=>opened.push(v),openPublication(){},commentsOpen:false,renderComments(){return null},renderMenu(){return null}}),()=>({clientWidth:320,querySelector:()=>null}));
 assert.match(JSON.stringify(r.toJSON()),/Story 1/);
 await click(r,'Next');assert.match(JSON.stringify(r.toJSON()),/Story 2/);
 await act(async()=>target.dispatchEvent(Object.assign(new Event('keydown'),{key:'ArrowLeft'})));
 assert.match(JSON.stringify(r.toJSON()),/Story 1/);
 const stage=()=>r.root.findAllByType('div').find(x=>x.props.onTouchStart);
 const touch=(x,y)=>({identifier:1,clientX:x,clientY:y});
 await act(async()=>stage().props.onTouchStart({touches:[touch(0,0)],target:{closest:()=>null}}));
 await act(async()=>stage().props.onTouchMove({touches:[touch(120,0)]}));
 assert.match(JSON.stringify(r.toJSON()),/Release to skip/);
 await act(async()=>stage().props.onTouchEnd({changedTouches:[touch(120,0)]}));
 assert.match(JSON.stringify(r.toJSON()),/Story 5/);
 assert.ok(seen.includes('first:4'));await click(r,'Next');assert.equal(closed.length,1);
}));
test('public stories open, restore scrolling and respond to browser history',async()=>fixture(async({mount,history,doc})=>{
 const r=await mount(h(PublicStories,{feed:feed('Public',[item('1')])}),()=>({querySelector:()=>null}));
 await click(r,'Stories of Public');assert.equal(history.state.swPublicStory,true);assert.equal(doc.body.style.overflow,'hidden');
 await click(r,'Close');assert.equal(history.state,null);assert.equal(doc.body.style.overflow,'auto');
}));
