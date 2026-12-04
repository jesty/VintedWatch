import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceInitials} from '../social/shared/source-initials.js';
import {route,profilePath,privateImage,feedFromPath,localPublicProfile,publicationDetailPath} from '../social/shared/navigation.js';
import {t,date} from '../social/shared/i18n.js';
function browserFixture(fn:()=>void){
 const descriptors=['window','location'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)] as const);
 const location={origin:'https://instance.example',pathname:'/social'};
 const window={location,__VW_ACCOUNT_ID__:'child',__VW_PRINCIPAL_ID__:'parent',SW_I18N:{t:(v:string)=>'translated '+v,date:(v:string)=>'date '+v}};
 Object.defineProperty(globalThis,'window',{configurable:true,value:window});
 Object.defineProperty(globalThis,'location',{configurable:true,value:location});
 try{fn()}finally{for(const [key,d] of descriptors){if(d)Object.defineProperty(globalThis,key,d);else Reflect.deleteProperty(globalThis,key)}}
}
test('source initials retain Unicode and empty fallback',()=>{
 assert.equal(sourceInitials('École Roma'),'ÉR');assert.equal(sourceInitials('news'),'NE');assert.equal(sourceInitials('!!!'),'?');assert.equal(sourceInitials('東京'),'東京');
});
test('navigation preserves delegated profile on private URLs only',()=>browserFixture(()=>{
 assert.equal(route(),'/social');assert.equal(profilePath('/social?x=1'),'/social?x=1&profile=child');
 assert.equal(privateImage('/api/images/a'),'/api/images/a?profile=child');assert.equal(privateImage('https://cdn.example/a'),'https://cdn.example/a');
 assert.equal(feedFromPath('/social/f/news-1'),'news-1');assert.equal(feedFromPath('/social/f/INVALID'),null);
 const w=(globalThis as any).window;w.__VW_PRINCIPAL_ID__='child';assert.equal(profilePath('/social'),'/social');delete w.__VW_ACCOUNT_ID__;assert.equal(profilePath('/social'),'/social');
}));
test('local public links and publication paths preserve origin checks',()=>browserFixture(()=>{
 const id='a'.repeat(40),post='12345678-1234-1234-1234-123456789abc',path='/social/u/'+id;
 assert.equal(localPublicProfile(path+'/'),true);assert.equal(localPublicProfile(path+'/index.html'),true);assert.equal(localPublicProfile('https://other.example'+path),false);assert.equal(localPublicProfile('/social'),false);assert.equal(localPublicProfile('http://['),false);
 assert.equal(publicationDetailPath(path+'/post/'+post),'/social/post/u_'+id+'/'+post);assert.equal(publicationDetailPath('https://other.example'+path+'/post/'+post),null);assert.equal(publicationDetailPath('/social'),null);assert.equal(publicationDetailPath('http://['),null);
}));
test('translation and date helpers preserve browser translation and fallback',()=>browserFixture(()=>{
 assert.equal(t('Hello'),'translated Hello');assert.equal(date('2026-01-01'),'date 2026-01-01');
 delete (globalThis as any).window.SW_I18N;assert.equal(t('Hello'),'Hello');assert.equal(date('2026-01-01'),new Date('2026-01-01').toLocaleString());
}));
