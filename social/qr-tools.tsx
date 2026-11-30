import React,{useEffect,useRef,useState} from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';

const webUrl=(raw:string):string|null=>{
 try{
  const url=new URL(raw.trim());
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.href.length>2048)return null;
  return url.href;
 }catch{return null}
};

export function ProfileQr({url,onClose,t}:{url:string;onClose:()=>void;t:(s:string)=>string}){
 const [image,setImage]=useState(''),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 useEffect(()=>{
  let active=true;
  void QRCode.toDataURL(url,{errorCorrectionLevel:'M',width:320,margin:3,color:{dark:'#21162D',light:'#FFFFFF'}})
   .then(value=>{if(active)setImage(value)})
   .catch(()=>{if(active)setError(t('Unable to generate QR code'))});
  return ()=>{active=false};
 },[url,t]);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};
  window.addEventListener('keydown',key);
  return ()=>window.removeEventListener('keydown',key);
 },[onClose]);
 return <div className="sw-qr-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <section className="sw-qr-dialog sw-card" role="dialog" aria-modal="true" aria-labelledby="sw-profile-qr-title">
   <div className="sw-row-between"><h2 id="sw-profile-qr-title">{t('Profile QR code')}</h2><button type="button" className="sw-create-close" onClick={onClose} aria-label={t('Close')}>✕</button></div>
   <p>{t('Scan to open and follow my public profile.')}</p>
   {error&&<p className="sw-error" role="alert">{error}</p>}
   {image?<img className="sw-qr-code" src={image} alt={t('QR code for public profile')}/>:!error&&<p role="status">{t('Generating QR code…')}</p>}
   <a className="sw-qr-url" href={url} target="_blank" rel="noopener noreferrer">{url}</a>
   <div className="sw-qr-actions"><button type="button" className="sw-secondary" onClick={()=>{void navigator.clipboard?.writeText(url).then(()=>{setCopied(true)}).catch(()=>setError(t('Unable to copy link')))}}>{copied?t('Copied!'):t('Copy link')}</button><button type="button" className="sw-primary" onClick={onClose}>{t('Close')}</button></div>
  </section>
 </div>;
}

export function QrScanner({onClose,onFollow,t,description,resultHelp,actionLabel}:{onClose:()=>void;onFollow:(url:string)=>void;t:(s:string)=>string;description?:string;resultHelp?:string;actionLabel?:string}){
 const videoRef=useRef<HTMLVideoElement|null>(null),canvasRef=useRef<HTMLCanvasElement|null>(null);
 const fileRef=useRef<HTMLInputElement|null>(null),stopped=useRef(false),found=useRef(false);
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[cameraReady,setCameraReady]=useState(false);
 useEffect(()=>{
  let active=true,stream:MediaStream|null=null,frame=0,last=0;
  stopped.current=false;found.current=false;
  async function start(){
   try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error(t('Camera is not available in this browser. You can choose a QR image instead.'));
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(!active){stream.getTracks().forEach(track=>track.stop());return}
    const video=videoRef.current;
    if(!video)return;
    video.srcObject=stream;
    await video.play();
    if(!active)return;
    setCameraReady(true);
    const scan=(now:number)=>{
     if(!active||stopped.current)return;
     frame=requestAnimationFrame(scan);
     if(now-last<150||video.readyState<2)return;
     last=now;
     const canvas=canvasRef.current;if(!canvas)return;
     const size=Math.min(700,Math.max(video.videoWidth,video.videoHeight));
     if(!size||!video.videoWidth||!video.videoHeight)return;
     const factor=Math.min(1,700/Math.max(video.videoWidth,video.videoHeight));
     canvas.width=Math.max(1,Math.round(video.videoWidth*factor));
     canvas.height=Math.max(1,Math.round(video.videoHeight*factor));
     const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return;
     ctx.drawImage(video,0,0,canvas.width,canvas.height);
     const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
     const foundCode=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'});
     if(foundCode&&!found.current){
      const normalized=webUrl(foundCode.data);
      if(!normalized){setError(t('This QR code does not contain a valid web URL.'));return}
      found.current=true;setUrl(normalized);setError('');stopped.current=true;
      stream?.getTracks().forEach(track=>track.stop());
      video.srcObject=null;
      setCameraReady(false);
     }
    };
    frame=requestAnimationFrame(scan);
   }catch(e){if(active)setError((e as Error).message||t('Could not open camera.'))}
  }
  void start();
  return ()=>{active=false;stopped.current=true;cancelAnimationFrame(frame);stream?.getTracks().forEach(track=>track.stop());if(videoRef.current)videoRef.current.srcObject=null};
 },[t]);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};
  window.addEventListener('keydown',key);
  return ()=>window.removeEventListener('keydown',key);
 },[onClose]);
 const scanImage=async(file:File|null)=>{
  if(!file)return;
  setError('');
  let bitmap:ImageBitmap|null=null;
  try{
   bitmap=await createImageBitmap(file);
   const canvas=canvasRef.current;if(!canvas)throw Error(t('Unable to scan this image'));
   const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   if(!ctx)throw Error(t('Unable to scan this image'));
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
   const code=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'});
   if(!code)throw Error(t('No QR code found in this image.'));
   const next=webUrl(code.data);
   if(!next)throw Error(t('This QR code does not contain a valid web URL.'));
   found.current=true;stopped.current=true;setUrl(next);setCameraReady(false);
   const video=videoRef.current;
   if(video?.srcObject){(video.srcObject as MediaStream).getTracks().forEach(track=>track.stop());video.srcObject=null}
  }catch(e){setError((e as Error).message)}
  finally{bitmap?.close()}
 };
 return <div className="sw-qr-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <section className="sw-qr-dialog sw-card" role="dialog" aria-modal="true" aria-labelledby="sw-qr-scanner-title">
   <div className="sw-row-between"><h2 id="sw-qr-scanner-title">{t('Scan QR code')}</h2><button type="button" className="sw-create-close" onClick={onClose} aria-label={t('Close')}>✕</button></div>
   <p>{description||t('Scan a QR code containing a website or profile URL.')}</p>
   {error&&<p role="alert" className="sw-error">{error}</p>}
   {!url&&<div className="sw-qr-camera"><video ref={videoRef} autoPlay muted playsInline aria-label={t('QR scanner camera')}/>{!cameraReady&&!error&&<p role="status">{t('Opening camera…')}</p>}</div>}
   <canvas ref={canvasRef} className="sw-qr-hidden" aria-hidden="true"/>
   {!url&&<><input ref={fileRef} type="file" accept="image/*" className="sw-file-hidden" aria-label={t('Choose QR image')} onChange={e=>{void scanImage(e.target.files?.[0]||null);e.target.value=''}}/><button type="button" className="sw-secondary" onClick={()=>fileRef.current?.click()}>{t('Choose QR image')}</button></>}
   {url&&<div className="sw-qr-result"><strong>{t('Link found')}</strong><p>{url}</p><small>{resultHelp||t('Feed will try to find a source to follow at this URL.')}</small></div>}
   <div className="sw-qr-actions"><button type="button" className="sw-secondary" onClick={onClose}>{t('Cancel')}</button>{url&&<button type="button" className="sw-primary" onClick={()=>onFollow(url)}>{actionLabel||t('Follow this link')}</button>}</div>
  </section>
 </div>;
}
