import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {act,create} from 'react-test-renderer';
import {CreatePicker} from '../social/app/create-picker.tsx';
import {PhotoEditingOverlays} from '../social/features/media/photo-editing-overlays.tsx';
import PhotoEditor from '../social/photo-editor.tsx';
const h=React.createElement;
async function fixture(fn){
 const old=new Map(),roots=[],events=[];
 for(const [k,v] of Object.entries({window:{},IS_REACT_ACT_ENVIRONMENT:true})){old.set(k,Object.getOwnPropertyDescriptor(globalThis,k));Object.defineProperty(globalThis,k,{configurable:true,value:v})}
 const mount=async(element)=>{let r;await act(async()=>{r=create(element)});roots.push(r);return r};
 const callbacks=names=>Object.fromEntries(names.split(',').map(k=>[k,(...v)=>events.push([k,...v])]));
 try{await fn({mount,events,callbacks})}finally{for(const r of roots)await act(async()=>r.unmount());for(const [k,d] of old){if(d)Object.defineProperty(globalThis,k,d);else Reflect.deleteProperty(globalThis,k)}}
}
test('create picker routes actions and dismisses only on backdrop or Escape',async()=>fixture(async({mount,events,callbacks})=>{
 const r=await mount(h(CreatePicker,{dialogRef:{current:null},...callbacks('close,startPost,follow,scan')}));
 const buttons=r.root.findAllByType('button');for(const b of buttons)await act(async()=>b.props.onClick());
 assert.deepEqual(events,[['close'],['startPost','post'],['startPost','story'],['follow'],['scan']]);
 const backdrop=r.root.findByProps({className:'sw-create-overlay'}),dialog=r.root.findByProps({role:'dialog'}),target={};let prevented=0,stopped=0;
 const e={target,currentTarget:target,preventDefault(){prevented++},stopPropagation(){stopped++}};
 await act(async()=>backdrop.props.onPointerDown({...e,target:{}}));assert.equal(prevented,0);
 await act(async()=>backdrop.props.onPointerDown(e));assert.equal(prevented,1);
 await act(async()=>backdrop.props.onClick({...e,target:{}}));assert.equal(events.length,5);
 await act(async()=>backdrop.props.onClick(e));assert.equal(stopped,1);
 await act(async()=>dialog.props.onKeyDown({key:'Enter'}));assert.equal(events.length,6);
 await act(async()=>dialog.props.onKeyDown({key:'Escape'}));assert.equal(events.length,7);
}));
test('avatar overlay keeps file selection, clearing and saving feedback',async()=>fixture(async({mount,events,callbacks})=>{
 const props={avatarInput:{current:null},photoToEdit:null,avatarSaving:false,...callbacks('selectAvatar,cancel,apply')};
 const r=await mount(h(PhotoEditingOverlays,props));const file=new File(['a'],'photo.jpg',{type:'image/jpeg'});const target={files:[file],value:'photo'};
 await act(async()=>r.root.findByType('input').props.onChange({target}));assert.deepEqual(events,[['selectAvatar',file]]);assert.equal(target.value,'');
 await act(async()=>r.root.findByType('input').props.onChange({target:{files:[],value:''}}));assert.deepEqual(events.at(-1),['selectAvatar',null]);
 await act(async()=>r.update(h(PhotoEditingOverlays,{...props,avatarSaving:true})));assert.match(JSON.stringify(r.toJSON()),/Saving profile photo/);
}));
