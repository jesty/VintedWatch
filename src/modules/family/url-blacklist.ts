// Glob matching uses literal segments rather than user-controlled regular expressions.
export function validateBlacklist(value:unknown):string[]{
 if(!Array.isArray(value)||value.length>200)throw Error('Invalid blacklist (maximum 200 rules)');
 return [...new Set(value.map(v=>{if(typeof v!=='string')throw Error('Invalid blacklist rule');const s=v.trim();if(!s||s.length>512||/[\s\u0000-\u001f]/.test(s)||(!/^https?:\/\//i.test(s)&&s.includes('/')))throw Error('Invalid URL or domain rule');return s}))];
}
function glob(pattern:string,value:string):boolean{
 const parts=pattern.split('*');if(parts.length===1)return pattern===value;
 if(!value.startsWith(parts[0])||!value.endsWith(parts[parts.length-1]))return false;
 let pos=parts[0].length;const end=value.length-parts[parts.length-1].length;
 for(const p of parts.slice(1,-1)){const i=value.indexOf(p,pos);if(i<0||i+p.length>end)return false;pos=i+p.length}
 return pos<=end;
}
export function blockedUrl(rules:string[],...urls:unknown[]):boolean{
 for(const raw of urls){if(typeof raw!=='string'||!raw)continue;let u:URL;try{u=new URL(raw)}catch{continue}
 for(const rule of rules){if(/^https?:\/\//i.test(rule)){const split=rule.indexOf('/',rule.indexOf('://')+3);const prefix=split<0?rule:rule.slice(0,split);const rest=split<0?'':rule.slice(split);if(glob(prefix.toLowerCase()+rest,u.origin.toLowerCase()+u.pathname+u.search)||glob(prefix.toLowerCase()+rest,u.origin.toLowerCase()+u.pathname+u.search+u.hash))return true}
 else{const host=u.hostname.toLowerCase().replace(/\.$/,'');const p=rule.toLowerCase().replace(/\.$/,'');if(glob(p,host)||(!p.includes('*')&&(host===p||host.endsWith('.'+p)))||(p.startsWith('*.')&&host===p.slice(2)))return true}}
 }return false;
}
