import test from 'node:test';
import assert from 'node:assert/strict';
import {demoCapacityWaitSeconds} from './demo.js';
test('demo capacity wait follows the first available slot',()=>{
 const now=1000000;
 assert.equal(demoCapacityWaitSeconds([now-1,now,now+60000],2,now),0);
 assert.equal(demoCapacityWaitSeconds([now+120001,now+60001],2,now),61);
 assert.equal(demoCapacityWaitSeconds([now+1],1,now),1);
 assert.equal(demoCapacityWaitSeconds([now+120000,now+60000,now+180000],2,now),120);
 assert.equal(demoCapacityWaitSeconds([],50,now),0);
});
