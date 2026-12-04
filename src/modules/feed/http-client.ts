import {safeHttp} from '../../safe-http.js';
import {rssGate} from '../../performance.js';
export async function readHttp(url:string,maxBytes=1_500_000):Promise<string>{return rssGate.run(async()=> (await safeHttp(url,{maxBytes,headers:{Accept:'application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9,*/*;q=0.2','User-Agent':'ownsfera/1.0 RSS reader'}})).body.toString('utf8'))}
