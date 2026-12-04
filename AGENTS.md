# AGENTS.md — ownsfera coding-agent instructions

> Read this file **before touching code**. Then read [docs/PROJECT_HANDOFF.md](docs/PROJECT_HANDOFF.md) for user-facing decisions, work in progress, and pitfalls. Also read [README.md](README.md) for setup and current features.

## Project and repository

- **App:** ownsfera. One personal feed for followed sources, Vinted searches, posts and stories.
- **GitHub:** `jesty/ownsfera`, private.
- **Canonical development branch:** `main`. The previous integration branch was merged and retired. Editor PR #7 merged; user approved direct maintenance on `main`.
- **Production:** Railway at https://secondwatch.up.railway.app, currently automatically deploying `feature/comments`. Preserve the production service's persistent `/data` volume, domains and secrets. Do not change deployment settings unless explicitly requested.
- **User language:** Italian. Prefer concise, action-focused communication, then verify GitHub CI and Railway deployment. Never claim a deployment or test succeeded without checking.

## Stack and main entry points

- Node.js **22+**, TypeScript, `tsx`, built-in Node HTTP server; SQLite persistence with legacy JSON migration/fallback and serialized writes. The supervisor runs separate HTTP, scraper and messaging processes.
- Backend/routes: `src/server.ts`. OAuth/sessions: `src/auth.ts`. Passkeys/WebAuthn: `src/passkeys.ts`. Device pairing: `src/device-link.ts`. Persistent user data: `src/multi-store.ts`.
- Search monitoring and storage (no separate UI), scanner: `src/scraper.ts`, subscription logic in `src/server.ts`.
- Feed API, discovery, follow, public feeds and posts: `src/social.ts`. Feed React UI: `social/main.tsx`; styling: `web/social.css`; HTML shell: `web/social.html`; image editor: `social/photo-editor.tsx`; QR tools: `social/qr-tools.tsx`; Devices UI: `social/devices.tsx`.
- WebAuthn browser functionality: `web/passkeys.js`, new device browser flow: `web/device-link.js` + `web/device-add.html`.
- Shared Android/PWA URL and file routing: `src/share.ts`, `src/share-upload.ts`, `web/manifest.webmanifest`, and `web/sw.js`.
- Link embeds and cards: `social/link-preview.tsx`; RSS thumbnail/media: `src/social-media.ts`.
- Internationalization: `web/i18n.js` (source keys in English, five languages including Italian). Update translations alongside new UI copy.

## Commands and validation

```bash
npm install --include=dev
npm run typecheck
npm run check:social
npm run build:social
npm test
node scripts/smoke-social.mjs
```

- GitHub Actions workflow: `.github/workflows/typecheck.yml`. Check the **final commit** and its exact run before reporting success.
- Railway automatically redeploys branch pushes. Verify deployed commit/hash and `SUCCESS` status rather than assuming it.
- `npm start` builds the Feed React bundle via `prestart`. Do not commit generated `web/social-app.js` unless repository policy changes.
- Avoid extra frameworks or creating a second Feed subsystem; extend the existing React app, backend and CSS.
- Test Vinted/Feed routing and account isolation. Production volume must never be destroyed or overwritten.

## Product rules to preserve

1. **Share target:**
   - Vinted search/brand/catalog link → follow the search in the unified feed. Item pages cannot be treated as search subscriptions.
   - Followable RSS, site, Substack, Bluesky, Mastodon, YouTube channel, Apple Podcasts, Spotify show etc. → source discovery/follow in the same feed. A known publication homepage such as `https://www.repubblica.it` follows its homepage feed.
   - An already-followed feed shared again → open **New post**, preserve the link, and explain *why* using a dismissible notice.
   - Ordinary shared link, text, photo/video/document → New post with prefilled content and embedded preview when available.
   - **When ambiguous, ask the person to choose** between following a feed and creating a post. Never silently follow an unrelated source.
2. **Feed My Profile:** profile editing via textual **Edit** beside **Public profile**, plus **QRcode** to show public profile URL. Avatar is tappable to choose a photo. Camera shortcut beside `+` opens a photo post; focus the message after taking a photo. Photo editor supports crop, rotate, zoom, drag. Keep image controls translucent, directly over the image.
3. **QR scanning:** `+` → scan URL to follow; profile QR and source scans are distinct from the **device pairing QR**.
4. **UI:** one feed with independent source/search icon filters and one compact settings menu. Followed lists expose URLs, edit/remove, timestamps and errors. No sound notifications; phone push is not yet implemented.
5. **Account / data safety:** User data belongs to stable `u_<40 hex>` account IDs, not individual keys. Never silently merge, delete, reassign or overwrite an account's data when adding a device.

## Passkeys and Devices: security-critical

- **Menu → Devices** is a shared page, `/social/devices`, used from the settings menu.
- A signed-out new device selects **Add this device** (`/devices/add`) and shows a **120-second QR**. Existing, authenticated device scans QR and explicitly approves; the new device then creates a WebAuthn credential for the **existing account ID**, verified server-side. The pairing secret is *not* embedded in QR; QR has public request ID only. New-device proof stays local.
- The active credential ID is embedded in the signed session; **never allow removing the credential used for this session or the account's last passkey**. Device/passkey labels are editable.
- Pairing requests currently use an **in-memory Map**, thus single-instance only; a process restart invalidates pending requests. Enrollment window after approval is two minutes. Treat the 120-second QR expiry as enforced server-side.
- New devices may have another account already: show explicit warning that data are **not merged or transferred** and could become inaccessible if their old passkey is lost. No account data are automatically deleted. Never promise irreversible destruction when implementation only switches sessions.
- All new requests and WebAuthn registration must be origin-checked, one-time, authenticated/approved where appropriate, and have tests. **Do not introduce a “merge accounts” or delete-account behavior casually.**
- Review the open work and caveats in [docs/PROJECT_HANDOFF.md](docs/PROJECT_HANDOFF.md) before changes.

## Working method

1. Fetch latest files and SHA from the active feature branch.
2. Make narrowly-scoped commits; avoid conflicting concurrent writes and preserve all current routes.
3. Run/inspect TypeScript, React build, tests, smoke and Railway deploy. Fix regressions before declaring finished.
4. Update `docs/PROJECT_HANDOFF.md` whenever product decisions, architecture, open issues or constraints materially change.
5. Never include secret credentials, live user data, account IDs, cookies or tokens in documentation or chat.

- Family design: read `docs/FAMILY_ACCOUNTS.md`. Do not activate new signup gates or profile switching until server ownership and authorization are integrated and tested.


## ownsfera rebranding (2026-12-01)

The official brand is `ownsfera` and the public GitHub Pages site is https://ownsfera.com. The repository is to be renamed to `jesty/ownsfera` after the rebrand is merged. The existing Railway application hostname (`https://secondwatch.up.railway.app`), persistent volume, credentials, database filename, browser storage keys and federation protocol identifiers must remain compatible. GitHub Pages hosts only the static website, not the authenticated backend. Do not change the production `PUBLIC_URL` without an explicit passkey migration plan. The new GHCR package may need to be made public separately. Verify CI, Pages deployment and existing instance sign-in before declaring the migration complete.

## Modular architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Browser-safe shared helpers live in `src/shared/`; keep server-only dependencies out of this directory. Preserve legacy entry points during the incremental migration.
