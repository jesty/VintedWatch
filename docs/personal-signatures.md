# Personal signatures — implementation plan

Status: policy foundation only; **not an enabled security feature**. Do not display a verified badge or expose active settings until all relevant enforcement paths are wired and tested.

## User preferences
Independent opt-in outgoing and incoming flags for posts, stories, comments, reactions, shares, follows and private messages. Defaults remain off for compatibility. Update/Delete/Undo inherit the original activity's protection in addition to the current category policy. Invalid proofs are rejected, not treated as missing. Existing server signatures remain mandatory.

## Threat model
OwnSfera currently has server-held instance and profile signing keys. The personal proof is additional to both. A compromised administrator can suppress activities and serve malicious web code. Protection against impersonation requires independent client verification and an independently trusted/pinned user key; a key advertised solely by the server is insufficient. First-use trust, recovery, synchronized passkeys and malicious frontend limitations must be disclosed.

## Implementation stages
1. Strict policy model and decision tests (this branch's initial commits).
2. Versioned deterministic signed payload: actor, activity kind, operation, target, content and media digests, original activity ID, audience, nonce and expiry; canonical encoding and domain separation. Verify exact payload before mutation. Store nonce and activity proof atomically; reject replay. Never infer proof validity from client JSON.
3. Use WebAuthn user-verified assertions to authorize device-generated non-exportable signing keys, with limited lifetime, scope and profile binding. Verify challenge, origin, RP ID, credential public key and signature. Do not treat login or generic step-up as an activity signature. Store signed delegation and revocations; independently pin identity keys and authenticate policy changes and key rotation.
4. Integrate outbound and inbound proof verification with comment-federation, profile-federation, messaging-federation, publication/RSS generation and local social mutations. Distinguish external unsigned RSS/Bluesky from signed OwnSfera activities. Retain proofs for lifecycle operations. Do not silently downgrade if proof generation fails. Enforce inbound preferences on all paths including direct local interactions, feeds, notifications and messages.
5. Persist signed policy per profile (including family/profile scope). Only expose settings when enforcement is available; require a personal signature to weaken outgoing policy. Make incoming filtering per recipient, not a global federation ban. Explain rejected interactions.
6. Add settings UI, translations, trusted-client proof display and key continuity warnings.
7. Test forged/substituted keys, policy rollback, removed proofs, replay, altered payload, wrong actor/audience, expiry/revocation, multi-device recovery, unauthorized edits/deletions, all transport paths and compatibility. Review cryptography before merge.

No changes to main, existing passkey login, or production enforcement in the foundation commits.
