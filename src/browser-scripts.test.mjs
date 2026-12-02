import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const source = readFileSync(new URL('./scraper.ts',import.meta.url),'utf8');
const extract = name => {
 const match = source.match(new RegExp('const '+name+' = String\\.raw`([\\s\\S]*?)`;'));
 assert.ok(match, `${name} presente`);
 assert.ok(!match[1].includes('__name'), 'nessun helper __name nel codice browser');
 return match[1];
};

test('script eseguibili direttamente come espressioni e non come funzioni non invocate', async () => {
 const document = {querySelectorAll: () => []};
 const context = {document, window:{scrollTo(){}}, setTimeout};
 const scrollResult = vm.runInNewContext(extract('SCROLL_CARDS_SCRIPT'), context);
 assert.equal(typeof scrollResult?.then,'function');
 await scrollResult;
 const cardsResult = vm.runInNewContext(extract('EXTRACT_CARDS_SCRIPT'), {...context, URL});
 assert.ok(Array.isArray(cardsResult));
 assert.equal(cardsResult.length,0);
});

test('extracts the image from the item container when image and link are siblings', () => {
 const img = {currentSrc:'https://images1.vinted.net/t/06_022bf_example.webp?s=test', naturalWidth:300, getAttribute:key=>key==='src'?'https://images1.vinted.net/t/06_022bf_example.webp?s=test':null};
 const link = {href:'https://www.vinted.it/items/10919922645-poison-ivy', getAttribute:()=>null, textContent:''};
 const title = {textContent:'Poison Ivy 43 Variant Kyuyong Eom'};
 const price = {textContent:'20,00 €'};
 const card = {
  getAttribute:key=>key==='data-testid'?'product-item-id-10919922645':null,
  querySelectorAll:selector=>selector==='a[href*="/items/"]'?[link]:[],
  querySelector:selector=>selector==='[data-testid$="--image--img"]'?img:selector==='[data-testid$="--description-title"]'?title:selector==='[data-testid$="--price-text"]'?price:null
 };
 const doc={baseURI:'https://www.vinted.it/',querySelectorAll:()=>[card]};
 const rows=vm.runInNewContext(extract('EXTRACT_CARDS_SCRIPT'),{document:doc,URL});
 assert.equal(rows.length,1);
 assert.equal(rows[0].imageUrl,img.currentSrc);
 assert.equal(rows[0].title,title.textContent);
 assert.equal(rows[0].price,price.textContent);
 assert.equal(rows[0].url,link.href);
});

test('empty catalog requires a visible explicit empty-state message on the catalog page',()=>{
 const run=(message,{title='Vinted',path='/catalog',visible=true,body=message}={})=>{
  const el={innerText:message,getClientRects:()=>visible?[{}]:[]};
  const main={innerText:body,querySelectorAll:()=>[el]};
  return vm.runInNewContext(extract('EMPTY_CATALOG_SCRIPT'),{document:{title,querySelector:()=>main},location:{pathname:path},getComputedStyle:()=>({visibility:'visible'})});
 };
 assert.equal(run('Nessun risultato trovato'),true);
 assert.equal(run('Non abbiamo trovato nessun articolo'),true);
 assert.equal(run('No items found'),true);
 assert.equal(run('Aucun article trouvé'),true);
 assert.equal(run('Loading…'),false);
 assert.equal(run('Nessun risultato trovato',{title:'Access denied'}),false);
 assert.equal(run('Nessun risultato trovato',{body:'Nessun risultato trovato CAPTCHA'}),false);
 assert.equal(run('Nessun risultato trovato',{path:'/login'}),false);
 assert.equal(run('Nessun risultato trovato',{visible:false}),false);
});
test('successful empty scan clears previous error and preserves listing history',async()=>{
 const {integrate}=await import('./merge.ts');
 const item={id:'123',title:'Previous listing',url:'https://www.vinted.it/items/123',firstSeen:'2026-11-30T00:00:00Z'};
 const watch={id:'watch',url:'https://www.vinted.it/catalog',name:'Search',initialized:true,seenIds:['123'],latest:[item],error:'No readable listings'};
 const checkedAt='2026-12-02T09:00:00Z';
 const result=integrate(watch,[],checkedAt);
 assert.equal(result.watch.error,undefined);
 assert.equal(result.watch.lastChecked,checkedAt);
 assert.deepEqual(result.watch.latest,[item]);
 assert.deepEqual(result.newItems,[]);
});

test('empty catalog recognizes an explicit multiline empty-state message',()=>{
 const el={innerText:'La tua ricerca non ha dato alcun risultato\\nProva a cambiare i filtri'.replace('\\n','\n'),getClientRects:()=>[{}]};
 const main={innerText:el.innerText,querySelectorAll:()=>[el]};
 assert.equal(vm.runInNewContext(extract('EMPTY_CATALOG_SCRIPT'),{document:{title:'Articoli | Vinted',querySelector:()=>main},location:{pathname:'/catalog'},getComputedStyle:()=>({visibility:'visible'})}),true);
});
