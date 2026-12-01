import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicIPv4,publicURL,safeHttp} from './safe-http.js';
import {setupTokenValid,RateLimiter} from './security.js';
test('reject private and special-use IP addresses',()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','172.16.0.1','192.168.1.1','100.64.0.1','198.18.0.1','::1','::ffff:127.0.0.1','224.0.0.1'])assert.equal(publicIPv4(ip),false,ip);
 assert.equal(publicIPv4('8.8.8.8'),true);
 for(const url of ['http://127.1/','http://2130706433/','http://user:pass@example.com/','http://example.com:8080/','file:///etc/passwd','http://localhost/'])assert.throws(()=>publicURL(url));
});
test('transport refuses local destination before connection',async()=>{await assert.rejects(safeHttp('http://127.0.0.1/'),/Private/);});
test('setup token is required and compared exactly',()=>{const token='a'.repeat(64);assert.ok(setupTokenValid(token,token));assert.ok(!setupTokenValid('',token));assert.ok(!setupTokenValid('a','a'));assert.ok(!setupTokenValid(token+'x',token));});
test('rate limit expires and refuses unbounded bucket growth',()=>{const l=new RateLimiter(2);assert.ok(l.allow('a',2,100,0));assert.ok(l.allow('a',2,100,1));assert.ok(!l.allow('a',2,100,2));assert.ok(l.allow('b',2,100,3));assert.ok(!l.allow('c',2,100,4));assert.ok(l.allow('c',2,100,104));});
