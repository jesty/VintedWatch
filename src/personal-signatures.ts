// Personal signature policy is independent of the transport/profile signatures.
export const personalActivityKinds=['post','story','comment','reaction','share','follow','message'] as const;
export type PersonalActivityKind=typeof personalActivityKinds[number];
export type PersonalSignaturePolicy={outgoing:Record<PersonalActivityKind,boolean>;incoming:Record<PersonalActivityKind,boolean>};
export type PersonalProofStatus='absent'|'valid'|'invalid';
export function defaultPersonalSignaturePolicy():PersonalSignaturePolicy{
 const flags=()=>Object.fromEntries(personalActivityKinds.map(kind=>[kind,false])) as Record<PersonalActivityKind,boolean>;
 return {outgoing:flags(),incoming:flags()};
}
export function parsePersonalSignaturePolicy(input:unknown):PersonalSignaturePolicy{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid personal signature policy');
 const raw=input as Record<string,unknown>,result=defaultPersonalSignaturePolicy();
 if(Object.keys(raw).some(key=>key!=='outgoing'&&key!=='incoming'))throw Error('Unknown policy field');
 for(const direction of ['outgoing','incoming'] as const){
  const flags=raw[direction];
  if(!flags||typeof flags!=='object'||Array.isArray(flags))throw Error('Invalid signature direction');
  const values=flags as Record<string,unknown>;
  if(Object.keys(values).length!==personalActivityKinds.length||Object.keys(values).some(key=>!personalActivityKinds.includes(key as PersonalActivityKind)))throw Error('Invalid activity kinds');
  for(const kind of personalActivityKinds){
   if(typeof values[kind]!=='boolean')throw Error('Invalid signature preference');
   result[direction][kind]=values[kind];
  }
 }
 return result;
}
// Only pass a status produced by a trusted cryptographic verifier, never request JSON.
// Lifecycle operations inherit the original proof requirement, even after settings change.
export function personalProofAllowed(required:boolean,proof:PersonalProofStatus,originalPersonallySigned=false):boolean{
 return proof==='valid'||(proof==='absent'&&!required&&!originalPersonallySigned);
}
