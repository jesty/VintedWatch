import {createHash,createPublicKey,generateKeyPairSync,sign,verify} from 'node:crypto';
import {database,getRecord,putRecord,recordIds,storageReady,transaction} from './sqlite-store.js';

export type SigningKeys={privateKey:string;publicKey:string};
export type ProfileKey=SigningKeys&{keyId:string;createdAt:number};
export type ProfileCertificate={version:1;issuer:string;profile:string;keyId:string;publicKey:string;createdAt:number};
export type CertifiedProfileKey={certificate:ProfileCertificate;signature:string};
const kind='federation-profile-key';
const validId=(id:string)=>/^u_[a-f0-9]{40}$/.test(id);
export function profileUrl(id:string,issuer:string){if(!validId(id))throw Error('Invalid profile');return new URL('/social/u/'+id.slice(2)+'/',issuer).href}
export function profileId(profile:string,issuer:string){const u=new URL(profile);const m=/^\/social\/u\/([a-f0-9]{40})\/$/.exec(u.pathname);if(u.origin!==issuer||u.username||u.password||u.search||u.hash||!m)throw Error('Invalid profile identity');return 'u_'+m[1]}
export function keyFingerprint(key:string){const parsed=createPublicKey(key);if(parsed.asymmetricKeyType!=='ed25519')throw Error('Invalid profile key');return createHash('sha256').update(parsed.export({type:'spki',format:'der'})).digest('hex')}
export function signValue(value:unknown,privateKey:string){return sign(null,Buffer.from(JSON.stringify(value)),privateKey).toString('base64url')}
export function verifyValue(value:unknown,signature:unknown,publicKey:string){try{return typeof signature==='string'&&/^[A-Za-z0-9_-]{86}$/.test(signature)&&createPublicKey(publicKey).asymmetricKeyType==='ed25519'&&verify(null,Buffer.from(JSON.stringify(value)),publicKey,Buffer.from(signature,'base64url'))}catch{return false}}
export function createProfileKey():ProfileKey{const kp=generateKeyPairSync('ed25519');const publicKey=kp.publicKey.export({format:'pem',type:'spki'}).toString();return {privateKey:kp.privateKey.export({format:'pem',type:'pkcs8'}).toString(),publicKey,keyId:keyFingerprint(publicKey),createdAt:Date.now()}}
export function readProfileKey(id:string):ProfileKey|undefined{if(!validId(id)||!storageReady())return undefined;return getRecord<ProfileKey>(kind,id)}
export function ensureProfileKey(id:string):ProfileKey{if(!validId(id))throw Error('Invalid profile');if(!storageReady())throw Error('Federation key storage unavailable');const old=readProfileKey(id);if(old)return old;const next=createProfileKey();database().prepare('INSERT OR IGNORE INTO records(kind,id,data) VALUES(?,?,?)').run(kind,id,JSON.stringify(next));return readProfileKey(id)!}
export function rotateProfileKey(id:string):ProfileKey{if(!validId(id)||!storageReady())throw Error('Federation key storage unavailable');const next=createProfileKey();putRecord(kind,id,next);return next}
export function rotateAllProfileKeys(ids:string[]):number{if(!storageReady())throw Error('Federation key storage unavailable');const all=[...new Set([...ids,...recordIds(kind)])].filter(validId);const keys=all.map(id=>({id,key:createProfileKey()}));transaction(()=>{for(const {id,key} of keys)putRecord(kind,id,key)});return keys.length}
export function publicKeyStatus(key:ProfileKey){return {keyId:key.keyId,createdAt:key.createdAt}}
export function certifyProfileKey(profile:string,issuer:string,key:ProfileKey,instancePrivateKey:string):CertifiedProfileKey{profileId(profile,issuer);const certificate:ProfileCertificate={version:1,issuer,profile,keyId:key.keyId,publicKey:key.publicKey,createdAt:key.createdAt};return {certificate,signature:signValue(certificate,instancePrivateKey)}}
export function verifyProfileCertificate(value:unknown,issuer:string,profile:string,keyId:string,instancePublicKey:string):string{
 const signed=value as CertifiedProfileKey|undefined,c=signed?.certificate;
 if(!c||c.version!==1||c.issuer!==issuer||c.profile!==profile||c.keyId!==keyId||!Number.isSafeInteger(c.createdAt)||c.createdAt<=0||typeof c.publicKey!=='string'||c.publicKey.length>512||!verifyValue(c,signed?.signature,instancePublicKey))throw Error('Invalid profile key certificate');
 profileId(profile,issuer);if(keyFingerprint(c.publicKey)!==keyId)throw Error('Invalid profile key fingerprint');return c.publicKey;
}
