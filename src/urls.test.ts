import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {normalizeSearchUrl, itemIdFromUrl, queryLabel, catalogUrlForScan, canonicalSearchUrl} from './urls.js';
import {integrate} from './merge.js';
import type {Watch} from './model.js';
test('filtri multipli mantenuti e valori volatili eliminati', () => {
  const u = new URL(canonicalSearchUrl('https://www.vinted.it/catalog?search_text=kapital&size_ids[]=207&size_ids[]=208&brand_ids[]=576107&time=123&page=5'));
  assert.deepEqual(u.searchParams.getAll('size_ids[]'), ['207','208']);
  assert.equal(u.searchParams.get('time'), null);
  assert.equal(u.searchParams.get('page'), null);
  assert.equal(u.searchParams.get('order'), 'newest_first');
  assert.match(queryLabel(u.toString()), /kapital/);
});
test('rifiuta domini esterni', () => assert.throws(() => normalizeSearchUrl('https://vinted.it.attacker.com/catalog')));
test('estrae id annuncio', () => assert.equal(itemIdFromUrl('https://www.vinted.it/items/123456-giacca'), '123456'));
test('prima scansione inizializza senza notificare', () => {
 const w: Watch = {id:'x',url:'',name:'',seenIds:[],latest:[],initialized:false};
 const item = {id:'1',title:'a',url:'https://www.vinted.it/items/1-a',firstSeen:'2026-01-01'};
 const first = integrate(w,[item],'2026-01-01');
 assert.equal(first.newItems.length,0);
 assert.equal(integrate(first.watch,[item,{...item,id:'2'}],'2026-01-02').newItems.length,1);
});

test('accepts a brand page and derives a catalog scan with newest-first order', () => {
  const saved = normalizeSearchUrl('https://www.vinted.it/brand/15357386-graphzero');
  assert.equal(new URL(saved).pathname, '/brand/15357386-graphzero');
  assert.equal(queryLabel(saved), 'Graphzero');
  const scan = new URL(catalogUrlForScan(saved));
  assert.equal(scan.pathname, '/catalog');
  assert.deepEqual(scan.searchParams.getAll('brand_ids[]'), ['15357386']);
  assert.equal(scan.searchParams.get('order'), 'newest_first');
});
test('normalizes brand page variants and rejects invalid paths', () => {
  const a = canonicalSearchUrl('https://www.vinted.it/brand/15357386-graphzero/?page=4&order=price_low_to_high');
  assert.equal(a, canonicalSearchUrl('https://www.vinted.it/brand/15357386-graphzero'));
  assert.throws(() => normalizeSearchUrl('https://www.vinted.it/brand/not-a-brand'));
});

test('canonical URLs collapse tracking, param order, arrays and brand landing pages', () => {
 const a=canonicalSearchUrl('https://vinted.it/catalog?time=100&size_ids[]=208&search_id=42&brand_ids[]=15357386&size_ids[]=207&page=4&size_ids[]=207&order=price_low_to_high');
 const b=canonicalSearchUrl('https://www.vinted.it/catalog?size_ids[]=207&brand_ids[]=15357386&size_ids[]=208&order=newest_first');
 assert.equal(a,b);
 assert.equal(canonicalSearchUrl('https://www.vinted.it/brand/15357386-graphzero'),canonicalSearchUrl('https://www.vinted.it/catalog?brand_ids[]=15357386'));
 assert.equal(canonicalSearchUrl('https://www.vinted.it/catalog?brand_ids[]=15357386&utm_source=test'),canonicalSearchUrl('https://www.vinted.it/catalog?brand_ids[]=15357386'));
 assert.notEqual(canonicalSearchUrl('https://www.vinted.it/catalog?brand_ids[]=15357386&size_ids[]=207'),canonicalSearchUrl('https://www.vinted.it/catalog?brand_ids[]=15357386'));
});


test('IT and FR catalog queries use one shared scan regardless of parameter order or tracking', () => {
 const it=canonicalSearchUrl('https://www.vinted.it/catalog?brand_ids[]=15357386&size_ids[]=207&time=123&order=price_low_to_high');
 const fr=canonicalSearchUrl('https://vinted.fr/catalog?search_id=999&size_ids[]=207&brand_ids[]=15357386&page=4');
 assert.equal(it,fr);
 assert.equal(new URL(it).hostname,'www.vinted.it');
});

test('IT and FR brand pages share the catalog cache; personal links remain unchanged',()=>{
 const fr='https://www.vinted.fr/brand/15357386-graphzero';
 const it='https://www.vinted.it/catalog?brand_ids[]=15357386';
 assert.equal(canonicalSearchUrl(fr),canonicalSearchUrl(it));
 assert.equal(normalizeSearchUrl(fr),fr);
});

test('different supported filters remain distinct even within shared group',()=>{
 assert.notEqual(canonicalSearchUrl('https://vinted.fr/catalog?brand_ids[]=123&size_ids[]=207'),canonicalSearchUrl('https://vinted.it/catalog?brand_ids[]=123&size_ids[]=208'));
});

test('other countries are not merged without verification',()=>{
 assert.notEqual(canonicalSearchUrl('https://vinted.de/catalog?brand_ids[]=123'),canonicalSearchUrl('https://vinted.it/catalog?brand_ids[]=123'));
 assert.notEqual(canonicalSearchUrl('https://vinted.com/catalog?brand_ids[]=123'),canonicalSearchUrl('https://vinted.fr/catalog?brand_ids[]=123'));
});

test('book language filters survive canonicalization without merging distinct searches',()=>{
 const raw='https://www.vinted.it/catalog?catalog%5B%5D=5425&language_book_ids%5B%5D=6439&order=newest_first&search_by_image_id=&search_by_image_uuid=&search_text=celestia+michele+fior';
 const result=new URL(catalogUrlForScan(raw));
 assert.deepEqual(result.searchParams.getAll('language_book_ids[]'),['6439']);
 assert.deepEqual(result.searchParams.getAll('catalog[]'),['5425']);
 assert.equal(result.searchParams.get('search_text'),'celestia michele fior');
 assert.equal(result.searchParams.has('search_by_image_id'),false);
 assert.notEqual(canonicalSearchUrl(raw),canonicalSearchUrl(raw.replace('6439','6440')));
 assert.notEqual(canonicalSearchUrl(raw),canonicalSearchUrl(raw.replace('&language_book_ids%5B%5D=6439','')));
 assert.equal(canonicalSearchUrl(raw),canonicalSearchUrl(raw.replace('language_book_ids%5B%5D','language_book_ids')));
});

test('future filters and image search identifiers are preserved automatically',()=>{
 const raw='https://www.vinted.it/catalog?future_filter[]=A&future_filter[]=B&future_flag=0&search_by_image_uuid=AbC&unknown=+Exact+&page=2&utm_source=x&fbclid=x&time=1&search_id=3&order=price_low_to_high';
 const canonical=canonicalSearchUrl(raw),p=new URL(canonical).searchParams;
 assert.deepEqual(p.getAll('future_filter[]'),['A','B']);
 assert.equal(p.get('future_flag'),'0');assert.equal(p.get('search_by_image_uuid'),'AbC');assert.equal(p.get('unknown'),' Exact ');
 for(const key of ['page','utm_source','fbclid','time','search_id'])assert.equal(p.has(key),false);
 assert.equal(p.get('order'),'newest_first');assert.equal(canonicalSearchUrl(canonical),canonical);
 assert.notEqual(canonical,canonicalSearchUrl(raw.replace('future_flag=0','future_flag=1')));
 assert.notEqual(canonical,canonicalSearchUrl(raw.replace('future_filter[]=A&future_filter[]=B','future_filter[]=B&future_filter[]=A')));
});
test('brand pages preserve additional filters and unknown parameter names safely',()=>{
 const p=new URL(catalogUrlForScan('https://www.vinted.it/brand/123-example?future=on&constructor=x&__proto__=y&size_ids[]=2')).searchParams;
 assert.equal(p.get('brand_ids[]'),'123');assert.equal(p.get('future'),'on');assert.equal(p.get('constructor'),'x');assert.equal(p.get('__proto__'),'y');assert.equal(p.get('size_ids[]'),'2');
});
