import {canonicalSearchUrl} from './urls.js';
export const DEMO_FEEDS=[
 {slug:'demo-nyt',name:'The New York Times',url:'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml'},
 {slug:'demo-wsj',name:'The Wall Street Journal',url:'https://feeds.content.dowjones.io/public/rss/RSSWorldNews'},
 {slug:'demo-bbc',name:'BBC News',url:'https://feeds.bbci.co.uk/news/rss.xml'},
 {slug:'demo-veritasium',name:'Veritasium',url:'https://www.youtube.com/feeds/videos.xml?channel_id=UCHnyfMqiRRG1u-2MsSQLbXA'},
 {slug:'demo-scishow',name:'SciShow',url:'https://www.youtube.com/feeds/videos.xml?channel_id=UCZYTClx2T1of7BRZ86-8fow'}
] as const;
export const DEMO_SEARCHES=[
 {name:'Open source books',url:'https://www.vinted.it/catalog?search_text=open%20source%20books&search_id=7031287076&catalog[]=2312&page=1&time=1796288076'},
 {name:'Pikachu',url:'https://www.vinted.it/catalog?search_text=pikachu&search_id=7031301352&page=1&time=1796288112&search_by_image_id=&catalog[]=4874'}
] as const;

export function demoSystemSearchUrls(enabled=process.env.DEMO_MODE==='true'){return enabled?DEMO_SEARCHES.map(s=>canonicalSearchUrl(s.url)):[]}
export function isDemoSystemFeed(url:string){return DEMO_FEEDS.some(f=>f.url===url)}
