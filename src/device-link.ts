/** One-time, time-bounded pairing requests; the displayed QR never contains the
 * initiator's private proof, so scanning it cannot enroll an attacker.
 * For clustered deployments use a shared atomic store instead of memory.
 */
import {randomBytes,timingSafeEqual} from 'node:crypto';
import type {Identity} from './auth.js';

type Pair={
 id:string;secret:string;created:number;expires:number;approvedAt?:number;
 owner?:Identity;previousAccount?:string;state:'pending'|'approved'|'registering'|'completed';
};
const requests=new Map<string,Pair>();
const QR_TTL=120_000;
const ENROLL_TTL=300_000;
const MAX_PENDING=100;
const now=()=>Date.now();
function sweep(){
 const time=now();
 for(const [id,p] of requests){
  if((p.approvedAt?time>p.approvedAt+ENROLL_TTL:time>p.expires)||p.state==='completed')requests.delete(id);
 }
}
function find(id:string,secret:string):Pair{
 sweep();
 const pair=requests.get(id);
 if(!pair||!secret||!pair.secret||secret.length!==pair.secret.length||!timingSafeEqual(Buffer.from(secret),Buffer.from(pair.secret)))throw Error('Pairing request expired or invalid');
 return pair;
}
export function startDeviceLink(previousAccount?:string){
 sweep();
 if(requests.size>=MAX_PENDING)throw Error('Too many device requests. Try again shortly.');
 const id=randomBytes(24).toString('base64url'),secret=randomBytes(32).toString('base64url');
 const pair:Pair={id,secret,created:now(),expires:now()+QR_TTL,previousAccount,state:'pending'};
 requests.set(id,pair);
 return {id,secret,expiresAt:pair.expires};
}
export function requestForQr(id:string){
 sweep();const pair=requests.get(id);
 return pair&&pair.state==='pending'&&pair.expires>now()?{id,expiresAt:pair.expires}:null;
}
export function approveDeviceLink(id:string,owner:Identity){
 sweep();const pair=requests.get(id);
 if(!pair||pair.state!=='pending'||pair.expires<=now())throw Error('QR code expired. Start a new request on the new device.');
 if(!/^u_[a-f0-9]{40}$/.test(owner.id))throw Error('Invalid account');
 if(pair.previousAccount===owner.id)throw Error('This device is already signed in to your account.');
 pair.owner={id:owner.id,name:owner.name,provider:'passkey',profileScope:owner.profileScope};
 pair.approvedAt=now();pair.state='approved';
 return {expiresAt:pair.approvedAt+ENROLL_TTL};
}
export function deviceLinkStatus(id:string,secret:string){
 const p=find(id,secret);
 return {status:p.state,expiresAt:p.approvedAt?p.approvedAt+ENROLL_TTL:p.expires,existingAccount:!!p.previousAccount&&p.previousAccount!==p.owner?.id};
}
export function linkRegistrationOwner(id:string,secret:string,starting:boolean):Identity{
 const p=find(id,secret);
 if(!p.owner||!p.approvedAt||p.approvedAt+ENROLL_TTL<=now())throw Error('Device pairing is not approved or has expired');
 if(starting){
  if(p.state!=='approved'&&p.state!=='registering')throw Error('Device pairing is no longer available');
  p.state='registering';
 }else if(p.state!=='registering')throw Error('Device pairing is not awaiting passkey verification');
 return p.owner;
}
/** Sign in with an existing synced key whether the new-device flow has attempted
 * registration or not. Both paths require the approved owner and private proof. */
export function linkExistingCredentialOwner(id:string,secret:string):Identity{
 const p=find(id,secret);
 if(!p.owner||!p.approvedAt||p.approvedAt+ENROLL_TTL<=now())throw Error('Device pairing is not approved or has expired');
 if(p.state!=='approved'&&p.state!=='registering')throw Error('Device pairing is no longer available');
 p.state='registering';
 return p.owner;
}
export function finishDeviceLink(id:string,secret:string){
 const p=find(id,secret);
 if(p.state!=='registering')throw Error('Device pairing is not awaiting verification');
 p.state='completed';requests.delete(id);
}
export function resetDeviceLink(id:string,secret:string){
 const p=find(id,secret);if(p.state==='registering')p.state='approved';
}
