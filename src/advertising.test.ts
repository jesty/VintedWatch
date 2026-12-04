import test from 'node:test';
import assert from 'node:assert/strict';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {affiliateUrl,validateAdSettings,handleAdSettings} from './modules/advertising/service.js';
test('advertising URL validation preserves HTTPS and rejects credentials',()=>{
 assert.equal(affiliateUrl('https://example.org/offer'),'https://example.org/offer');
 assert.equal(affiliateUrl('http://example.org/offer'),null);
 assert.equal(affiliateUrl('https://user:pass@example.org/offer'),null);
});
test('advertising requires approval and consent before activation',()=>{
 assert.throws(()=>validateAdSettings({enabled:true,hostPublisherId:'',privacyUrl:'',googleCmpPublished:false,platformApproved:false}),/approval and consent/);
 assert.equal(validateAdSettings({enabled:false,hostPublisherId:'',privacyUrl:'',googleCmpPublished:false,platformApproved:false}).enabled,false);
});
test('advertising settings deny non-admin requests without touching storage',async()=>{
 let status=0;const res={writeHead:(code:number)=>{status=code},end:()=>{}} as unknown as ServerResponse;
 assert.equal(await handleAdSettings({} as IncomingMessage,res,'adsense-settings','GET',false),true);assert.equal(status,403);
 assert.equal(await handleAdSettings({} as IncomingMessage,res,'timeline','GET',false),false);
});
