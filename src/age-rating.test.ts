import test from 'node:test';
import assert from 'node:assert/strict';
import {ageAt,validateBirthDate,ageAllowed} from './age-rating.js';
test('age changes on birthday',()=>{const now=new Date('2026-12-02T00:00:00Z');assert.equal(ageAt('2013-12-02',now),13);assert.equal(ageAt('2013-12-03',now),12);assert.throws(()=>validateBirthDate('2026-02-30',now));assert.throws(()=>validateBirthDate('2027-01-01',now))});
test('age labels respect exact thresholds',()=>{for(const age of [0,12,13,15,16,17,18,80]){assert.equal(ageAllowed(age,{}),true);for(const label of [13,16,18])assert.equal(ageAllowed(age,{ageRating:label}),age>=label)}assert.equal(ageAllowed(18,{ageRating:99}),false)});
