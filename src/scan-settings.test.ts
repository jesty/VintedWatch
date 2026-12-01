import test from 'node:test';
import assert from 'node:assert/strict';
import {validTiming,delayBetween} from './scan-settings.js';
const timing={intervalSeconds:180,sameDomainSeconds:10,differentDomainSeconds:2};
test('timing validation rejects unsafe or fractional values',()=>{assert.deepEqual(validTiming(timing),timing);for(const v of [{...timing,intervalSeconds:0},{...timing,sameDomainSeconds:0},{...timing,differentDomainSeconds:121},{...timing,intervalSeconds:30.5}])assert.throws(()=>validTiming(v))});
test('domain-aware delay ignores www prefix and distinguishes Vinted country domains',()=>{assert.equal(delayBetween('https://www.vinted.it/catalog','https://vinted.it/items/1',timing),10000);assert.equal(delayBetween('https://vinted.it/catalog','https://vinted.fr/catalog',timing),2000)});
