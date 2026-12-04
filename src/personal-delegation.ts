import {createHash} from 'node:crypto';
import {verifyAuthenticationResponse} from '@simplewebauthn/server';
import type {AuthenticationResponseJSON} from '@simplewebauthn/server';
import {delegationChallenge,type PersonalDelegation,type VerifiedDelegation} from './personal-proof.js';

// This trust record must come from an independently established identity binding,
// not from the untrusted envelope or a fresh server-controlled key advertisement.
export type TrustedPersonalCredential={actor:string;id:string;publicKey:Uint8Array;origin:string;rpId:string;counter:number};
export async function verifyPersonalDelegation(delegation:PersonalDelegation,assertion:AuthenticationResponseJSON,trusted:TrustedPersonalCredential,now=Date.now()):Promise<{verified:VerifiedDelegation;newCounter:number}>{
 const challenge=delegationChallenge(delegation);
 if(delegation.actor!==trusted.actor||delegation.credentialId!==trusted.id||assertion.id!==trusted.id||now<delegation.issuedAt||now>delegation.expiresAt)throw Error('Invalid delegation identity or lifetime');
 const origin=new URL(trusted.origin);
 if(origin.origin!==trusted.origin||new URL(trusted.actor).origin!==trusted.origin||origin.hostname!==trusted.rpId||origin.protocol!=='https:')throw Error('Invalid trusted credential origin');
 const result=await verifyAuthenticationResponse({
  response:assertion,expectedChallenge:challenge,expectedOrigin:trusted.origin,expectedRPID:trusted.rpId,
  credential:{id:trusted.id,publicKey:trusted.publicKey,counter:trusted.counter},
  requireUserVerification:true,
 });
 if(!result.verified)throw Error('Invalid personal delegation assertion');
 return {verified:{delegation:structuredClone(delegation),credentialFingerprint:createHash('sha256').update(trusted.publicKey).digest('hex')},newCounter:result.authenticationInfo.newCounter};
}
// Persist the verified delegation, new counter and one-time challenge consumption atomically.
// Revocation and credential continuity must be checked by the integration layer.
