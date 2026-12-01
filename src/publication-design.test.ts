import test from 'node:test';
import assert from 'node:assert/strict';
import {validateGallery,validateStoryDesign,defaultStoryDesign} from './publication-design.js';
const owner='u_'+'a'.repeat(40),origin='https://example.test';
const image=origin+'/social/media/'+owner.slice(2)+'/'+'b'.repeat(64)+'.webp';
test('gallery preserves order and rejects foreign or invalid media',()=>{assert.deepEqual(validateGallery([image,image],owner,origin),[image,image]);assert.throws(()=>validateGallery([image], 'u_'+'c'.repeat(40),origin));assert.throws(()=>validateGallery(Array(11).fill(image),owner,origin));assert.throws(()=>validateGallery([image+'?x=1'],owner,origin));});
test('story design bounds and validates styles and overlay content',()=>{assert.deepEqual(validateStoryDesign(defaultStoryDesign()),defaultStoryDesign());const layer={id:'a',text:'Hi ❤️',x:50,y:50,size:8,color:'#ffffff'};assert.equal(validateStoryDesign({background:'#123456',layers:[layer],duration:30}).layers[0].text,layer.text);assert.throws(()=>validateStoryDesign({background:'url(evil)',layers:[]}));assert.throws(()=>validateStoryDesign({background:'#123456',layers:[{...layer,x:999}]}));assert.throws(()=>validateStoryDesign({background:'#123456',layers:[layer,layer]}));assert.throws(()=>validateStoryDesign({background:'#123456',layers:[],duration:31}));});
