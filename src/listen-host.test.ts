import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeListenHost,listenOrigin} from './listen-host.js';
test('bracketed IPv6 is normalized for Node listen',()=>{assert.equal(normalizeListenHost('[::]'),'::');assert.equal(normalizeListenHost('[::1]'),'::1');assert.equal(normalizeListenHost('0.0.0.0'),'0.0.0.0');assert.equal(normalizeListenHost('127.0.0.1'),'127.0.0.1');assert.equal(normalizeListenHost('localhost'),'localhost');assert.equal(listenOrigin('::1',3000),'http://[::1]:3000')});
