export function sourceInitials(name:string):string{
 const words=name.match(/[\p{L}\p{N}]+/gu)||[];
 return (words.length>1?words.slice(0,2).map(word=>Array.from(word)[0]).join(''):Array.from(words[0]||'').slice(0,2).join('')).toLocaleUpperCase()||'?';
}
