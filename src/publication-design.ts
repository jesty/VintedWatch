export const MAX_POST_IMAGES=10, MAX_STORY_SECONDS=30;
export type StoryLayer={id:string;text:string;x:number;y:number;size:number;color:string};
export type StoryDesign={background:string;layers:StoryLayer[];duration?:number};
const color=(v:unknown)=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
const bounded=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export const defaultStoryDesign=():StoryDesign=>({background:'#7446d9',layers:[]});
export function validateStoryDesign(value:unknown):StoryDesign{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid story design');
 const v=value as StoryDesign;
 if(!color(v.background)||!Array.isArray(v.layers)||v.layers.length>12)throw Error('Invalid story design');
 const ids=new Set<string>();
 const layers=v.layers.map(l=>{
  if(!l||typeof l.id!=='string'||!/^[-a-z0-9]{1,60}$/i.test(l.id)||ids.has(l.id)||typeof l.text!=='string'||!l.text.trim()||l.text.length>200||!bounded(l.x,5,95)||!bounded(l.y,5,95)||!bounded(l.size,3,18)||!color(l.color))throw Error('Invalid story layer');
  ids.add(l.id);return {id:l.id,text:l.text,x:l.x,y:l.y,size:l.size,color:l.color};
 });
 if(v.duration!==undefined&&!bounded(v.duration,0.1,MAX_STORY_SECONDS))throw Error('Story video must be 30 seconds or shorter');
 return {background:v.background,layers,...(v.duration===undefined?{}:{duration:v.duration})};
}
export function validateGallery(value:unknown,owner:string,origin:string):string[]{
 if(!Array.isArray(value)||!value.length||value.length>MAX_POST_IMAGES)throw Error('Invalid photo gallery');
 const prefix='/social/media/'+owner.slice(2)+'/';
 return value.map(v=>{
  if(typeof v!=='string')throw Error('Invalid gallery image');
  let u:URL;try{u=new URL(v)}catch{throw Error('Invalid gallery image')}
  if(u.origin!==origin||u.username||u.password||u.search||u.hash||!u.pathname.startsWith(prefix)||!/^\/social\/media\/[a-f0-9]{40}\/[a-f0-9]{64}\.webp$/.test(u.pathname))throw Error('Invalid gallery image');
  return u.href;
 });
}
