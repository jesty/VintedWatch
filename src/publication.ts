// Parse a publication age shown by Vinted on the item detail page.
// Relative ages are estimates (not an exact publication timestamp).
export function publicationFromText(text:string,observedAt=new Date()):string|null {
 const value=text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
 if(!value)return null;
 const match=value.match(/(?:uploaded|published|listed|posted|caricato|caricata|pubblicato|pubblicata|inserito|inserita|mis en ligne|ajoute|ajoutee|date de publication|publication)\s*[:\-]?\s*(?:il\s+y\s+a\s+)?(?:about\s+|circa\s+|environ\s+)?(\d{1,4})\s*(second(?:s|i|o|e)?|sec(?:s)?|minute(?:s|i|o)?|min(?:s)?|hour(?:s)?|ora|ore|heure(?:s)?|day(?:s)?|giorn(?:o|i)|jour(?:s)?|week(?:s)?|settiman(?:a|e)|semaine(?:s)?|month(?:s)?|mes(?:e|i)|mois|year(?:s)?|ann(?:o|i|ee|ees)?)(?:\s+ago|\s+fa|\s+plus tot)?/i)
  ||value.match(/(?:il\s+y\s+a\s+)(\d{1,4})\s*(secondes?|minutes?|heures?|jours?|semaines?|mois|ans?)/i);
 if(!match)return null;
 const n=Number(match[1]),unit=match[2];
 if(!Number.isFinite(n)||n<0)return null;
 let seconds=0;
 if(/^(second|sec)/.test(unit))seconds=n;
 else if(/^(min)/.test(unit))seconds=n*60;
 else if(/^(hour|ora|ore|heure)/.test(unit))seconds=n*3600;
 else if(/^(day|giorn|jour)/.test(unit))seconds=n*86400;
 else if(/^(week|settiman|semaine)/.test(unit))seconds=n*7*86400;
 else if(/^(month|mes|mois)/.test(unit))seconds=n*30*86400;
 else if(/^(year|ann)/.test(unit))seconds=n*365*86400;
 if(!seconds||seconds>30*365*86400)return null;
 return new Date(observedAt.getTime()-seconds*1000).toISOString();
}

// Unknown upload dates sort last; discovery/scanning time must never influence feed order.
export function compareByPublication(a:{publishedAt?:string;id:string},b:{publishedAt?:string;id:string}):number {
 if(a.publishedAt&&!b.publishedAt)return -1;
 if(b.publishedAt&&!a.publishedAt)return 1;
 if(a.publishedAt&&b.publishedAt&&a.publishedAt!==b.publishedAt)return b.publishedAt.localeCompare(a.publishedAt);
 return b.id.localeCompare(a.id,undefined,{numeric:true});
}
