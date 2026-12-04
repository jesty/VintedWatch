/** Resize full-resolution camera photos before uploading them. The 15 MB limit is applied after compression. */
export async function preparePhoto(file:File):Promise<File>{
 if(!file.type.startsWith('image/'))return file;
 let bitmap:ImageBitmap;
 // Decode close to upload resolution on Chrome/Android to avoid huge camera bitmaps.
 // Older browsers may not support resize options; the canvas still scales down safely.
 try{bitmap=await createImageBitmap(file,{resizeWidth:2048,resizeQuality:'high'})}
 catch{bitmap=await createImageBitmap(file)}
 try{
  if(!bitmap.width||!bitmap.height)throw Error('Invalid image dimensions');
  const ratio=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
  const targetW=Math.max(1,Math.round(bitmap.width*ratio));
  const targetH=Math.max(1,Math.round(bitmap.height*ratio));
  const canvas=document.createElement('canvas');
  canvas.width=targetW;canvas.height=targetH;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('Canvas is unavailable');
  ctx.drawImage(bitmap,0,0,targetW,targetH);
  const data=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image encoding failed')),'image/jpeg',0.82));
  return new File([data],(file.name.replace(/\.[^.]*$/,'')||'photo')+'.jpg',{type:'image/jpeg',lastModified:Date.now()});
 }finally{bitmap.close()}
}
