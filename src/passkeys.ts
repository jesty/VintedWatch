import {revokeCredentialSessions} from './device-sessions.js';
import {randomBytes} from 'node:crypto';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {
 generateRegistrationOptions,verifyRegistrationResponse,
 generateAuthenticationOptions,verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import type {RegistrationResponseJSON,AuthenticationResponseJSON} from '@simplewebauthn/server';
import type {Identity} from './auth.js';
import {ROOT} from './multi-store.js';

type Passkey={id:string;userId:string;userName:string;publicKey:string;counter:number;transports?:string[];createdAt:string;standalone?:boolean;name?:string;profileScope?:string[]};
type Challenge={kind:'register'|'signup'|'login'|'stepup';sessionId?:string;challenge:string;userId?:string;profileScope?:string[];expires:number};
const storagePath=join(ROOT,'shared','passkeys.json');
const tokenName=(process.env.PUBLIC_URL||'').startsWith('https://')?'__Host-sw_passkey':'sw_passkey';
const isSecure=(process.env.PUBLIC_URL||'').startsWith('https://');
const challenges=new Map<string,Challenge>();
const CHALLENGE_TTL=5*60_000;
const LIMIT_CHALLENGES=1000;
let stored:Passkey[]|null=null;
let loadPromise:Promise<Passkey[]>|null=null;
let writeQueue:Promise<void>=Promise.resolve();

function origin(){const value=process.env.PUBLIC_URL||'http://localhost:3000';return new URL(value).origin}
function rpID(){return new URL(origin()).hostname}
function setChallengeCookie(res:ServerResponse,value:string,maxAge:number){
 const flags=['Path=/','HttpOnly','SameSite=Strict','Max-Age='+maxAge];
 if(isSecure)flags.push('Secure');
 res.appendHeader('Set-Cookie',`${tokenName}=${value}; ${flags.join('; ')}`);
}
function cookie(req:IncomingMessage){
 const entry=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(tokenName+'='));
 return entry?.slice(tokenName.length+1)||'';
}
function issueChallenge(res:ServerResponse,pending:Omit<Challenge,'expires'>){
 const now=Date.now();
 for(const [key,value] of challenges)if(value.expires<=now)challenges.delete(key);
 if(challenges.size>=LIMIT_CHALLENGES)throw Error('Too many pending passkey requests, try again shortly');
 const nonce=randomBytes(32).toString('base64url');
 challenges.set(nonce,{...pending,expires:now+CHALLENGE_TTL});
 setChallengeCookie(res,nonce,300);
}
function takeChallenge(req:IncomingMessage,res:ServerResponse,kind:Challenge['kind']):Challenge{
 const nonce=cookie(req);
 setChallengeCookie(res,'',0);
 const value=challenges.get(nonce);
 challenges.delete(nonce);
 if(!value||value.kind!==kind||value.expires<Date.now())throw Error('Passkey request expired. Please try again.');
 return value;
}
async function load():Promise<Passkey[]>{
 if(stored)return stored;
 if(!loadPromise)loadPromise=(async()=>{
  let data:unknown;
  try{data=JSON.parse(await readFile(storagePath,'utf8'))}
  catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')data={version:1,passkeys:[]};else throw error}
  if(!data||typeof data!=='object'||!Array.isArray((data as {passkeys?:unknown}).passkeys))throw Error('Invalid passkey storage');
  stored=(data as {passkeys:Passkey[]}).passkeys;
  return stored;
 })().catch(error=>{loadPromise=null;throw error});
 return loadPromise;
}
function persist():Promise<void>{
 // Write a cloned snapshot and serialize writes so a later save cannot be overwritten by an older one.
 const snapshot=JSON.stringify({version:1,passkeys:structuredClone(stored)},null,2);
 const task=writeQueue.catch(()=>{}).then(async()=>{
  await mkdir(join(ROOT,'shared'),{recursive:true,mode:0o700});
  const tmp=`${storagePath}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`;
  await writeFile(tmp,snapshot,{mode:0o600,flag:'wx'});
  await rename(tmp,storagePath);
 });
 writeQueue=task;
 return task;
}
export async function listPasskeyPrincipals(){return [...new Set((await load()).map(k=>k.userId))]}
export async function listPasskeys(userId:string,currentCredentialId?:string){
 const keys=await load();
 return keys.filter(k=>k.userId===userId).map(k=>({id:k.id,createdAt:k.createdAt,name:k.name||'Device '+k.createdAt.slice(0,10),current:!!currentCredentialId&&k.id===currentCredentialId,profileScope:k.profileScope}));
}
export async function renamePasskey(userId:string,keyId:string,name:string){
 const value=name.trim().slice(0,60);
 if(!value)throw Error('Device name cannot be empty');
 const keys=await load(),key=keys.find(k=>k.id===keyId&&k.userId===userId);
 if(!key)throw Error('Passkey not found');
 const old=key.name;
 key.name=value;
 try{await persist()}catch(error){key.name=old;throw error}
 return {id:key.id,name:key.name};
}
export async function deletePasskey(userId:string,keyId:string,currentCredentialId?:string):Promise<boolean>{
 if(currentCredentialId&&keyId===currentCredentialId)throw Error('You cannot remove the passkey used on this device.');
 const keys=await load();
 const index=keys.findIndex(k=>k.id===keyId&&k.userId===userId);
 if(index<0)return false;
 if(keys.filter(k=>k.userId===userId&&!k.profileScope).length<=1&&!keys[index].profileScope)throw Error('Keep at least one passkey for this account');
 revokeCredentialSessions(userId,keyId);
 const [removed]=keys.splice(index,1);
 try{await persist()}catch(error){keys.splice(index,0,removed);throw error}
 return true;
}
export async function registrationOptions(identity:Identity,res:ServerResponse){
 const keys=await load();
 const options=await generateRegistrationOptions({
  rpName:'ownsfera',rpID:rpID(),timeout:120_000,
  userID:new Uint8Array(Buffer.from(identity.id,'utf8')),
  userName:identity.name, userDisplayName:identity.name,
  attestationType:'none',
  excludeCredentials:keys.filter(k=>k.userId===identity.id).map(k=>({id:k.id,transports:k.transports})),
  authenticatorSelection:{residentKey:'required',userVerification:'required'},
  supportedAlgorithmIDs:[-7,-257],
 });
 issueChallenge(res,{kind:'register',challenge:options.challenge,userId:identity.id,profileScope:identity.profileScope});
 return options;
}
export async function verifyRegistration(identity:Identity,req:IncomingMessage,res:ServerResponse,data:RegistrationResponseJSON,deviceName?:string){
 const challenge=takeChallenge(req,res,'register');
 if(challenge.userId!==identity.id||JSON.stringify(challenge.profileScope)!==JSON.stringify(identity.profileScope))throw Error('Passkey registration belongs to another account');
 const result=await verifyRegistrationResponse({
  response:data,expectedChallenge:challenge.challenge,expectedOrigin:origin(),expectedRPID:rpID(),
  requireUserVerification:true,
 });
 if(!result.verified||!result.registrationInfo)throw Error('Passkey registration failed');
 const credential=result.registrationInfo.credential;
 const keys=await load();
 if(keys.some(k=>k.id===credential.id))throw Error('This passkey is already registered');
 keys.push({
  id:credential.id,userId:identity.id,userName:identity.name,profileScope:challenge.profileScope,
  publicKey:Buffer.from(credential.publicKey).toString('base64url'),
  counter:credential.counter,transports:credential.transports,
  createdAt:new Date().toISOString(),standalone:keys.some(k=>k.userId===identity.id&&k.standalone),name:typeof deviceName==='string'&&deviceName.trim()?deviceName.trim().slice(0,60):'New device',
 });
 try{await persist()}catch(error){keys.pop();throw error}
 return credential.id;
}
/**
 * Independent sign-up: registration begins without an existing OAuth identity.
 * The account ID is random and is not activated until WebAuthn attestation verifies.
 */
export async function standaloneRegistrationOptions(res:ServerResponse){
 const userId='u_'+randomBytes(20).toString('hex');
 const options=await generateRegistrationOptions({
  rpName:'ownsfera',rpID:rpID(),
  userID:new Uint8Array(Buffer.from(userId,'utf8')),
  userName:userId,userDisplayName:'ownsfera account',
  attestationType:'none',
  authenticatorSelection:{residentKey:'required',userVerification:'required'},
  supportedAlgorithmIDs:[-7,-257],
 });
 issueChallenge(res,{kind:'signup',challenge:options.challenge,userId});
 return options;
}
/** Create and sign into a standalone account only after verified user presence. */
export async function finishStandaloneRegistration(req:IncomingMessage,res:ServerResponse,data:RegistrationResponseJSON):Promise<Identity>{
 const pending=takeChallenge(req,res,'signup');
 if(!pending.userId||!/^u_[a-f0-9]{40}$/.test(pending.userId))throw Error('Invalid passkey registration');
 const verified=await verifyRegistrationResponse({
  response:data,expectedChallenge:pending.challenge,expectedOrigin:origin(),expectedRPID:rpID(),
  requireUserVerification:true,
 });
 if(!verified.verified||!verified.registrationInfo)throw Error('Passkey registration failed');
 const credential=verified.registrationInfo.credential;
 const keys=await load();
 if(keys.some(k=>k.id===credential.id||k.userId===pending.userId))throw Error('This passkey is already registered');
 const userName='ownsfera user';
 const record:Passkey={
  id:credential.id,userId:pending.userId,userName,
  publicKey:Buffer.from(credential.publicKey).toString('base64url'),
  counter:credential.counter,transports:credential.transports,
  createdAt:new Date().toISOString(),standalone:true,name:'First device',
 };
 keys.push(record);
 try{await persist()}catch(error){const index=keys.indexOf(record);if(index>=0)keys.splice(index,1);throw error}
 return {id:pending.userId,name:userName,provider:'passkey',credentialId:credential.id};
}
export async function authenticationOptions(res:ServerResponse,approvedAccountId?:string,stepupSession?:string){
 const keys=approvedAccountId?(await load()).filter(k=>k.userId===approvedAccountId&&(!stepupSession||!k.profileScope)):[];
 if(approvedAccountId&&!keys.length)throw Error('The approved account has no existing passkey');
 const options=await generateAuthenticationOptions({
  rpID:rpID(),userVerification:'required',
  allowCredentials:approvedAccountId?keys.map(k=>({id:k.id,transports:k.transports})):[]
 });
 issueChallenge(res,{kind:stepupSession?'stepup':'login',challenge:options.challenge,userId:approvedAccountId,sessionId:stepupSession});
 return options;
}
export async function verifyAuthentication(req:IncomingMessage,res:ServerResponse,data:AuthenticationResponseJSON,approvedAccountId?:string,stepupSession?:string):Promise<Identity>{
 const pending=takeChallenge(req,res,stepupSession?'stepup':'login');
 if(stepupSession&&(pending.sessionId!==stepupSession||pending.userId!==approvedAccountId))throw Error('Verification belongs to another session');
 const keys=await load();
 const key=keys.find(k=>k.id===data.id);
 if(stepupSession&&key?.profileScope)throw Error('Unrestricted passkey required');
 if(!key)throw Error('Passkey not registered. Create an account with passkey or use a linked account.');
 if(approvedAccountId&&key.userId!==approvedAccountId)throw Error('This passkey belongs to a different account. No accounts or data were changed.');
 const verified=await verifyAuthenticationResponse({
  response:data,expectedChallenge:pending.challenge,expectedOrigin:origin(),expectedRPID:rpID(),
  credential:{id:key.id,publicKey:new Uint8Array(Buffer.from(key.publicKey,'base64url')),counter:key.counter,transports:key.transports},
  requireUserVerification:true,
 });
 if(!verified.verified)throw Error('Passkey authentication failed');
 const previousCounter=key.counter;
 key.counter=verified.authenticationInfo.newCounter;
 try{await persist()}catch(error){key.counter=previousCounter;throw error}
 return {id:key.userId,name:key.userName,provider:'passkey',credentialId:key.id,profileScope:key.profileScope};
}

export async function deleteDemoPasskeys(id:string){const keys=await load();stored=keys.filter(k=>k.userId!==id);await persist()}
