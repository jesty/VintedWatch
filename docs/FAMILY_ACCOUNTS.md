# Family accounts — approved design

Status: authorization model and unit tests only; not connected to production authentication yet.

## Entities
- Instance administrator: the first verified account on a fresh instance; only this identity can authorize new people. Existing installations with exactly one persisted principal automatically assign that principal; installations with multiple existing principals require trusted operator proof. Never use login order.
- Principal: independently authenticated person with their own passkeys and revocable browser sessions.
- Profile: existing account ID or new random ID owned by a principal. Each has independent search subscriptions, private feed settings/read state, publishing identity and public feed. A principal may switch between their profiles without reauthenticating.
- Family: voluntarily created membership group. An administrator manages membership metadata, not other adults' content. Adult can leave without losing profile or credentials. Minor is a role only; parental controls are a later feature.

## Required integration before activation
1. Persist the registry atomically in the existing volume; establish the instance administrator without guessing from login order or replacing legacy accounts. Bootstrap must serialize concurrent first registrations. Block unapproved signup at both options and verification after ownership established; preserve existing legacy recovery.
2. Keep the principal ID in signed cookies and revocation records. Resolve active profile server-side on every private request. Use a profile-specific request guard so another browser tab with an old profile cannot accidentally publish as the new active profile. Separate authentication routes (passkeys/devices/logout) from data routes. Never trust a client-supplied profile ID without authorization.
3. Reuse device pairing with one-time authorization for a new principal and scoped profiles; do not allow an existing synced key from a different principal to become that person's credential. Separate shared personal profiles from independent adult credentials.
4. UI: family creation, account invitation and QR approval, profile switcher, roles, adult leave. Keep family metadata private. Add localized strings and Help.
5. Tests: concurrent bootstrap, invitation replay, unauthorized profile switching, cross-profile write/read isolation, account switching in multiple tabs, revocation, legacy migration and smoke tests. Real devices must be tested before treating enrollment as production ready.

No migration or authentication changes are activated in this first commit. Existing production data and login stay unchanged. No parental controls or new public visibility rules are implemented.

## First integration
Registry persists in shared/families.json. Existing identities are preserved; public standalone signup is closed on an existing installation. For multiple existing principals without an administrator, set FAMILY_ADMIN_SETUP_TOKEN (random at least 32 characters) in the trusted deployment environment, sign in with the intended existing account, enter it in Family and profiles, then remove the environment variable. Fresh installations assign the first verified standalone account. Family member enrollment uses the existing QR device flow, selecting a pending new member. Profile selection uses an authorized request header and full reload, so stale tabs remain bound to their own profile. Native browser share target and direct authenticated image routes still need profile-aware handling; scoped passkeys within one principal and real-device validation are not complete.

## Credential scope and routing
New paired credentials can be restricted to selected profiles of the same principal; the scope is bound into WebAuthn registration and signed sessions. Restricted sessions cannot manage devices/family or escalate permissions. Existing keys retain full access to their own profiles. Private image URLs include validated profile selection. New family member credentials remain independent. Native share target defaults to the primary (or first allowed) profile; shares are drafts, not automatic publications. Operator setup token is needed only for ambiguous multi-account migrations. A sole existing principal becomes instance administrator automatically; family creation remains explicit.
