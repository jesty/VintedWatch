import {chromium, type Browser, type APIRequestContext} from 'playwright';
import type {Item} from './model.js';
import {itemIdFromUrl, catalogUrlForScan} from './urls.js';
import type {Page, BrowserContext} from 'playwright';

type ScrapedAnchor = {url:string; title:string; imageUrl?:string; price?:string};

// Gli script browser sono sorgente JavaScript puro, non funzioni trasformate da tsx.
// Anche i callback interni (map, find, Promise) restano privi di helper __name.
const SCROLL_CARDS_SCRIPT = String.raw`(async () => {
  const cards = Array.from(document.querySelectorAll('[data-testid^="product-item-id-"]'))
    .filter(el => /^product-item-id-\d+$/.test(el.getAttribute('data-testid') || ''))
    .slice(0, 100);
  for (let i = 0; i < cards.length; i += 10) {
    cards[i]?.scrollIntoView({block: 'center'});
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  window.scrollTo(0, 0);
})()`;

// Real Vinted catalog markup (Nov 2026): image and item link are SIBLINGS
// within [data-testid="product-item-id-<number>"]. Never search only inside <a>.
// Scripts stay raw strings to avoid tsx injecting __name into Playwright's VM.
const EXTRACT_CARDS_SCRIPT = String.raw`(() => {
  const cards = Array.from(document.querySelectorAll('[data-testid^="product-item-id-"]'))
    .filter(el => /^product-item-id-\d+$/.test(el.getAttribute('data-testid') || ''));
  const rows = [];
  const seen = new Set();
  for (const card of cards) {
    const id = (card.getAttribute('data-testid') || '').replace('product-item-id-', '');
    const link = Array.from(card.querySelectorAll('a[href*="/items/"]'))
      .find(a => /^\/items\/\d+/.test(new URL(a.href,document.baseURI).pathname));
    if (!link || seen.has(id)) continue;
    seen.add(id);
    const img = card.querySelector('[data-testid$="--image--img"]') || card.querySelector('img');
    const srcset = value => value?.split(',').map(s => s.trim().split(/\s+/)[0]).filter(Boolean).pop();
    const candidates = [img?.currentSrc, img?.getAttribute('src'), img?.getAttribute('data-src'),
      img?.getAttribute('data-original'), srcset(img?.getAttribute('srcset')),
      srcset(img?.getAttribute('data-srcset'))];
    let imageUrl;
    for (const value of candidates) {
      if (!value || value.startsWith('data:') || value.startsWith('blob:')) continue;
      try {
        const parsed = new URL(value,document.baseURI);
        if (parsed.protocol === 'https:' && /(^|\.)vinted\.(net|com)$/.test(parsed.hostname)) {
          imageUrl = parsed.href; break;
        }
      } catch {}
    }
    const title = card.querySelector('[data-testid$="--description-title"]')?.textContent?.trim()
      || img?.getAttribute('alt') || link.getAttribute('aria-label') || link.textContent?.trim() || '';
    const price = card.querySelector('[data-testid$="--price-text"]')?.textContent?.trim()
      || card.querySelector('[data-testid$="--total-price"]')?.textContent?.trim();
    rows.push({url: link.href, title: title.replace(/\s+/g,' ').slice(0,160), imageUrl, price});
  }
  return rows;
})()`;

export class VintedBrowser {
 private browser?: Browser;
 async fetch(url: string, _seenIds: string[] = []): Promise<{items: Item[]; request: APIRequestContext}> {
  this.browser ??= await chromium.launch({headless:true});
  const context = await this.browser.newContext({locale:'it-IT', viewport:{width:1365,height:900}});
  const page = await context.newPage();
  try {
   const response = await page.goto(catalogUrlForScan(url),{waitUntil:'domcontentloaded',timeout:45_000});
   if (!response || !response.ok()) throw new Error(`HTTP ${response?.status() ?? '?'} from Vinted`);
   await page.locator('a[href*="/items/"]').first().waitFor({state:'attached',timeout:18_000}).catch(()=>{});
   // Le foto possono essere lazy-loaded e il tag img puo' avere un src placeholder.
   // Passiamo il sorgente come stringa: tsx/esbuild può introdurre helper Node
   // (__name) nelle callback annidate, non disponibili nella pagina Playwright.
   await page.evaluate(SCROLL_CARDS_SCRIPT);
   await page.waitForTimeout(350);
   const title = await page.title();
   const result: unknown = await page.evaluate(EXTRACT_CARDS_SCRIPT);
   if (!Array.isArray(result)) throw new Error('Invalid listing extraction result (expected an array)');
   const anchors = result as ScrapedAnchor[];
   const items: Item[] = [], ids = new Set<string>();
   for (const a of anchors) {
    const id = itemIdFromUrl(a.url);
    if (!id || ids.has(id)) continue;
    const linkUrl = new URL(a.url);
    if (linkUrl.hostname !== new URL(url).hostname) continue;
    ids.add(id);
    // Anche gli articoli gia' noti vanno riletti per ricostruire immagini mancanti.
    items.push({id,title:a.title || `Listing #${id}`,url:linkUrl.toString(),firstSeen:new Date().toISOString(),imageUrl:a.imageUrl,price:a.price});
   }
   if (anchors.length === 0) throw new Error(`No readable listings (${title}). Vinted may be blocking access or may have changed its layout.`);
   // Il download deve usare la sessione del browser, per mantenere cookie e user agent.
   // Creiamo una request separata: il context della pagina verra' chiuso in finally.
   const request = await this.browser.newContext({locale:'it-IT', storageState:await context.storageState(), userAgent:await page.evaluate('navigator.userAgent')});
   const requestContext = request.request;
   // Il chiamante deve chiudere il contesto dopo il download.
   this.pendingContexts.set(requestContext, {requestContext: request, pageContext: context, page});
   return {items: items.slice(0,96), request:requestContext};
  } catch (error) { await context.close(); throw error; }
 }
 private pendingContexts = new Map<APIRequestContext, {requestContext:BrowserContext;pageContext:BrowserContext;page:Page}>();
 /** Image CDN requests sometimes return 403. Capture the actual loaded image as PNG from the browser. */
 async screenshotImage(request:APIRequestContext, itemId:string):Promise<Buffer|undefined> {
  const entry=this.pendingContexts.get(request);
  if(!entry|| !/^\d+$/.test(itemId))return;
  const image=entry.page.locator(`[data-testid="product-item-id-${itemId}"] img`).first();
  try {
   if (!await image.count()) return undefined;
   await image.scrollIntoViewIfNeeded({timeout:4000});
   await image.evaluate(`async el => {
      if (!(el instanceof HTMLImageElement)) return;
      if (el.complete && el.naturalWidth > 80) return;
      await Promise.race([
        new Promise(resolve => { el.addEventListener('load', resolve, {once:true}); el.addEventListener('error', resolve, {once:true}); }),
        new Promise(resolve => setTimeout(resolve, 3500))
      ]);
   }`);
   if (await image.evaluate('el => el instanceof HTMLImageElement && el.naturalWidth > 80')) {
    return await image.screenshot({type:'png',timeout:5000,animations:'disabled'});
   }
  }catch{}
  return undefined;
 }
 async release(request: APIRequestContext) {
  const entry=this.pendingContexts.get(request);if(!entry)return;
  this.pendingContexts.delete(request);
  await Promise.all([entry.requestContext.close().catch(()=>{}), entry.pageContext.close().catch(()=>{})]);
 }
 async close() {
  await Promise.all([...this.pendingContexts.keys()].map(req=>this.release(req)));
  await this.browser?.close(); this.browser=undefined;
 }
}
