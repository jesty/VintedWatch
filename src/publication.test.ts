import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compareByPublication,publicationFromText} from './publication.js';

test('publication ages are parsed from explicit labels without using scan time as a fallback',()=>{
 const now=new Date('2026-11-27T12:00:00.000Z');
 assert.equal(publicationFromText('Uploaded 3 hours ago',now),'2026-11-27T09:00:00.000Z');
 assert.equal(publicationFromText('Pubblicato 2 giorni fa',now),'2026-11-25T12:00:00.000Z');
 assert.equal(publicationFromText('Mis en ligne il y a 4 jours',now),'2026-11-23T12:00:00.000Z');
 assert.equal(publicationFromText('no timestamp shown',now),null);
});

test('feed order uses publication date, unknown dates last, not firstSeen',()=>{
 const items=[
  {id:'9',publishedAt:'2026-11-20T00:00:00.000Z',firstSeen:'2026-11-27T12:00:00.000Z'},
  {id:'10',publishedAt:'2026-11-26T00:00:00.000Z',firstSeen:'2026-11-21T12:00:00.000Z'},
  {id:'99',firstSeen:'2026-11-27T13:00:00.000Z'},
 ];
 assert.deepEqual(items.sort(compareByPublication).map(i=>i.id),['10','9','99']);
});
