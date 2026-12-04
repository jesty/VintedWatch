import {getRecord,putRecord} from '../../sqlite-store.js';
export type Timing={intervalSeconds:number;sameDomainSeconds:number;differentDomainSeconds:number};
export function validTiming(value:unknown):Timing{
 if(!value||typeof value!=='object')throw Error('Invalid scraping settings');
 const v=value as Timing;
 for(const [n,min,max] of [[v.intervalSeconds,30,86400],[v.sameDomainSeconds,1,120],[v.differentDomainSeconds,1,120]] as const)if(!Number.isInteger(n)||n<min||n>max)throw Error('Invalid scraping interval or delay');
 return {intervalSeconds:v.intervalSeconds,sameDomainSeconds:v.sameDomainSeconds,differentDomainSeconds:v.differentDomainSeconds};
}
export function scanTiming():Timing{
 const saved=getRecord<Timing>('scanner','timing');
 return validTiming(saved??{intervalSeconds:Number(process.env.SCAN_INTERVAL_SECONDS??180),sameDomainSeconds:Math.max(1,Number(process.env.SCAN_DELAY_SECONDS??5)),differentDomainSeconds:Math.max(1,Number(process.env.SCAN_DIFFERENT_DOMAIN_DELAY_SECONDS??process.env.SCAN_DELAY_SECONDS??5))});
}
export function saveScanTiming(value:unknown){const timing=validTiming(value);putRecord('scanner','timing',timing);return timing}
export function scanDomain(url:string){return new URL(url).hostname.toLowerCase().replace(/^www\./,'')}
export function delayBetween(previous:string,next:string,timing:Timing){return 1000*(scanDomain(previous)===scanDomain(next)?timing.sameDomainSeconds:timing.differentDomainSeconds)}
