# SecondWatch

Independent search monitoring with a purple magnifying-glass-and-clock identity. **Currently supports Vinted only.** SecondWatch is not affiliated with, endorsed by, sponsored by or associated with Vinted. External changes may prevent the service from working without notice. The software is provided as-is, without guarantees of accuracy or availability; to the maximum extent permitted by applicable law, its operators disclaim responsibility for losses arising from reliance on it.

## Official Docker image (GitHub Container Registry)

SecondWatch can also be installed from the project's Docker image, built from the same GitHub source by [GitHub Actions](.github/workflows/publish-container.yml).

**Image:** `ghcr.io/jesty/secondwatch`

```bash
docker pull ghcr.io/jesty/secondwatch:feature
```

The `:feature` tag follows the current feature branch and is **not a stable release**. Every published build also has an immutable-by-convention `:sha-<commit>` tag. The `:latest` and semantic-version tags are reserved for tagged releases (`v1.2.3` etc.), not for daily development builds.

**Important:** GHCR packages are initially private by default. Until the owner changes the image package's visibility to **Public** in GitHub Package settings, anonymous `docker pull` will fail; the example above is usable by everyone **only after the package is published and made public**. No real image is claimed available before its publish workflow succeeds.

To deploy the image with persistent user data, pass `PUBLIC_URL` (the final HTTPS origin), a stable random `SESSION_SECRET` (at least 32 characters), and mount a persistent volume at `/data` with `WATCH_DATA_DIR=/data`. See [Docker/GHCR self-hosting guide](docs/DEPLOY_DOCKER.md). Deploying a fresh image does not migrate accounts from any other instance.

## Deploy your own SecondWatch on Railway (public GitHub source)

SecondWatch is designed to be deployable as a **single Railway service** from this repository's root `Dockerfile`, with its **own HTTPS hostname**, **64-character generated session secret**, and **persistent volume** mounted at `/data`. This creates an independent installation of both **Feed** and **Auction**, with passkey sign-in and data belonging to that installation.

**[Railway self-hosting and template setup guide](docs/DEPLOY_RAILWAY.md)** — includes the exact variable values and first-run checklist.

The repository is currently private and the official one-click Railway template **has not been published**. After the repository is made public and a release branch is selected, the template can use this GitHub source directly. We will add the real **Deploy on Railway** button only after the template is tested and assigned a URL.

## Multiuser edition

SecondWatch combines Feed and Auction with passkey (FIDO2/WebAuthn) sign-up and sign-in. Google/Facebook are no longer standard login options; legacy OAuth is available only for recovering an existing account before adding a passkey. Without a configured public URL and session secret, the app starts in a local, single-user mode. With OAuth configured, user-isolated searches share a sequential scanner. The interface supports English, Italian, French, Spanish, and Portuguese and is mobile responsive.

## Setup

1. Node.js 22+ (`npm install`, `npx playwright install chromium`).
2. **Local mode (no login):** simply run `npm start`; no `.env`, `PUBLIC_URL` or OAuth credentials are required. The server binds to `127.0.0.1:3000` by default and opens the browser. Existing `~/.vinted-ink-monitor/state.json` searches are imported once into the persistent local account when its subscriptions are still empty; the original file is not deleted.
3. **Authenticated mode (passkeys):** copy `.env.example` to `.env` and set `PUBLIC_URL` and `SESSION_SECRET`. Google/Facebook credentials are only relevant to older account recovery. `npm start` does **not** load `.env` automatically: use `node --env-file=.env --import tsx src/server.ts` or export variables in your shell. For development `npm start` after exporting them.
4. Set `PUBLIC_URL` to the exact origin users visit. For production, use HTTPS and a reverse proxy (e.g. Caddy) with `HOST=127.0.0.1` if it is on the same host, or a protected Docker network. Configure the OAuth redirect URIs:
   - Google: `${PUBLIC_URL}/auth/google/callback` (configure OAuth web application in Google Cloud Console).
   - Facebook: `${PUBLIC_URL}/auth/facebook/callback` (configure Facebook Login for Web and valid OAuth redirect URI in Meta Developers).
5. Provide a strong stable `SESSION_SECRET` via a secret manager, not git.
6. In production point `WATCH_DATA_DIR` to a mounted persistent directory. The previous name `VINTED_WATCH_DATA_DIR` continues to work for existing installations, but new installations should use `WATCH_DATA_DIR`. Never run multiple independent app instances sharing the same JSON files. This is a **single-process** scanner.

If neither OAuth nor a complete PUBLIC_URL/SESSION_SECRET pair is configured, login is entirely bypassed. Guest access is deliberately localhost-only by default: deploying it publicly without auth would expose everyone’s searches and administrative actions. For mobile/remote use, configure OAuth and HTTPS. An explicit `VINTED_WATCH_ALLOW_GUEST_REMOTE=1` override exists solely for a trusted private network (e.g. behind Tailscale). The app only enables configured identity providers otherwise. Accounts are identified by their provider-specific stable subject; different Google and Facebook identities are **not linked** automatically.

## Passkey authentication (FIDO2 / WebAuthn)

Passkeys can be used **completely independently**: a person may create a new account and later sign in using only a passkey. Google/Facebook authentication remains available as an alternative and is not required.

1. To create a standalone account, select **Create account with a passkey** on the public landing page and confirm on the device. Alternatively, sign in with Google/Facebook and link a passkey to your existing account.
2. Once signed in, open **Settings → Add a passkey (optional)** to enroll additional devices/passkeys, using biometrics, PIN, or compatible security keys.
3. On a later visit, choose **Sign in with a passkey**. The registered passkey restores the **same user ID and saved searches**.
4. Registered passkeys are listed in Settings and can be removed, but the last passkey on a standalone account cannot be removed. **There is no email/password recovery for standalone passkey accounts. Losing every registered passkey can permanently lock you out.** Create an additional passkey on another device or a synced passkey manager before relying exclusively on this login method.

The server checks challenge, origin, relying-party ID, user verification, cryptographic signature, and authenticator counter using `@simplewebauthn/server`. Only public credential material is saved in `shared/passkeys.json` on the persistent data volume, not any private key. Registration challenges are one-use and expire after five minutes. Passkeys require a secure origin (**HTTPS**, or localhost in development) and a compatible browser. The RP ID is derived from `PUBLIC_URL`: switching domains invalidates previously enrolled passkeys for the new domain. Keep `PUBLIC_URL`, `SESSION_SECRET`, and the persistent volume stable. The one-time challenges live in the Node process, so this implementation is for **one instance only**.

## Storage

```
${WATCH_DATA_DIR:-~/.vinted-ink-monitor}/
  users/u_<sha256 prefix>/state.json         # own subscriptions and custom display names
  shared/searches.json                       # canonical URLs, scan cache, global scan timing
  shared/images/<sha256>                     # shared downloaded photos
  shared/passkeys.json                       # WebAuthn credential IDs, public keys and counters
```

## Server-only scan configuration

The scheduler runs automatically, with no end-user pause button or interval controls. Configure these environment variables on the server:

```dotenv
SCAN_PAUSED=false             # true disables all background scans (requires server restart)
SCAN_INTERVAL_SECONDS=180    # delay after a full scan cycle
SCAN_DELAY_SECONDS=5         # delay between successive URL fetches
```

Changes require restarting the server. Users still have their own **display names**, filters, and sound preferences. Identical searches are merged into one scan using a canonical catalog URL: volatile parameters (`time`, `search_id`, `page`), unknown trackers, and the ordering of parameters or repeated filter values do not produce new fetches. A `/brand/<id>-<slug>` link and the equivalent catalog brand filter share the same scan. Each user keeps the URL they originally added for the external-link button. Existing shared URLs are merged in memory and saved without discarding the historical images/listings when the process boots.

Canonicalization deliberately retains supported filters such as brand, size, price, category, colors, condition, and search text. Adding a newly supported Vinted filter requires adding its name to the explicit allowlist in `src/urls.ts` so different filters do not accidentally collapse.

**Important difference:** `Clear cache & refetch` in multiuser mode requests a fresh scan for the requesting account but **does not delete shared images, first-seen IDs, or listing cache**. This protects other users. A shared-cache purge should only be available to a trusted server administrator. The UI text reflects this.

Existing legacy single-user data at `~/.vinted-ink-monitor/state.json` is **not auto-imported into an arbitrary account**. Back it up and explicitly migrate it to the correct user if necessary.

## Known limitations

- OAuth requires provider credentials, configured callback URLs, and HTTPS in production; third-party provider approval may be needed for general public availability.
- Facebook account information and IDs are validated server-side; only name and derived opaque ID are kept.
- JSON files + memory are intended for a single Node process. For multiple replicas/large scale, move users and subscriptions to SQLite/Postgres and use a distributed scan lock/queue.
- The current `Clear cache` action preserves shared data. For accurate large-scale isolation, use per-user notification event history in a database.
- Vinted may restrict automated access under its terms. Check permissions before providing this as a public service.

## Cross-country scan grouping (IT + FR)

Vinted Italy and France are configured to share **one scanner/cache identity** for equal supported filters. This is a deliberate operator-verified optimization, not a guarantee of Vinted's future results. `https://vinted.it/brand/15357386-graphzero` and `https://vinted.fr/catalog?brand_ids[]=15357386` map to one canonical scanner URL on `www.vinted.it`. Both users still see the personal display name they selected and can open their original URL.

The scheduler is strictly sequential and only scans unique canonical URLs. All other country hosts remain separate until independently verified. Do not mix in new countries merely because cross-border shipping exists.

**Migration:** on the next startup, `loadShared()` recalculates canonical URLs and merges existing IT/FR watches, preserving the union of seen IDs, latest listings, and cached image paths. Back up `shared/searches.json` before the first upgrade. No per-user subscription or custom display name is rewritten. Historical records remain bounded by the existing cache limits.

**Trade-off:** if country-specific search results differ (shipping, localization, availability), a shared IT scan can omit FR-only listings. To undo the grouping, remove the IT/FR alias in `src/urls.ts`; for full restoration of separate historical caches, restore a pre-migration backup of `shared/searches.json`.

## Authentication fallback

- **Neither OAuth nor PUBLIC_URL+SESSION_SECRET configured:** automatic local single-user mode; no login page, no sign-out button, localhost only by default. Persistent data lives under `users/<stable-local-id>/state.json` and the existing shared cache. Legacy searches from `ROOT/state.json` are imported on first local boot if the local account has no searches.
- **PUBLIC_URL and a 32+ character SESSION_SECRET configured:** multiuser authentication with standalone passkey signup/login, even without any OAuth credentials. Configured Google and/or Facebook providers also remain available as optional alternatives.
- Do not expose guest mode publicly: every visitor would be the same user.


## Installable PWA and sharing Vinted searches

Android (Chrome): serve the app over **HTTPS** (localhost is only suitable for development). Install SecondWatch from the browser menu. From a Vinted `/catalog?...` search or `/brand/<id>-<slug>` page, tap **Share → SecondWatch**. The app receives the URL through `/share-target`, validates it on the server, and uses the existing per-user `/api/watches` endpoint. Duplicate canonical searches are still rejected for that user and shared scans are deduplicated across users. An authenticated user must sign in if prompted; shared links are saved across the OAuth redirect in that tab.

iOS/iPadOS: Web Share Target is **not supported** by Safari home-screen web apps. Continue to use **Add search**, the desktop bookmarklet, or a separately configured Apple Shortcut accepting URLs from the iOS share sheet and opening the hosted HTTPS app's `/share-target?url=<URL-encoded-Vinted-link>`. The shortcut is a workaround, not a native PWA share target.

Only allowlisted Vinted HTTPS catalog and brand-page URLs are accepted. Item/product pages, external hosts, HTTP URLs, and malformed shares are rejected with a notice. The GET share route never modifies data; saving uses the authenticated POST endpoint. Every user keeps their own search display names while sharing the canonical scanner and image cache. An Android installation requires a reachable HTTPS origin and the manifest and service worker.


## GitHub and versioning

This repository is intended to be **private**. Keep runtime data and secrets outside Git.
All app files are tracked except those listed in `.gitignore`.
After creating an empty **private** repository on GitHub, push it with:

```bash
git remote add origin https://github.com/YOUR_USERNAME/vinted-watch.git
git push -u origin main
```

The application is not deployed merely by publishing the source to GitHub.


## Railway deployment (Docker + persistent volume)

The repository includes a `Dockerfile` based on the official Playwright image matching the pinned `playwright@1.58.0` package. This includes Chromium and required OS libraries; **do not install Chromium at application startup**. Railway should use the Dockerfile builder.

1. In Railway, add a **persistent volume** to the SecondWatch service with mount path **`/data`**. The app automatically uses `RAILWAY_VOLUME_MOUNT_PATH` when `WATCH_DATA_DIR` is absent. Alternatively set `WATCH_DATA_DIR=/data` explicitly. Make sure both paths match exactly.
2. Configure Google OAuth for public access and set `PUBLIC_URL=https://YOUR-DOMAIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SESSION_SECRET`. Do not enable public guest access.
3. Set public networking / target port to match the actual `PORT` environment variable. The app binds to `0.0.0.0` automatically on Railway.
4. Deploy a **single replica**, because the scanner uses in-memory state and JSON files. Keep the data and the image cache on the mounted volume.
5. Check the startup log: `Data: /data` (or your chosen mount). If it still shows `/root/.vinted-ink-monitor`, the volume was not configured correctly.

**Important:** Files written to the old ephemeral path `/root/.vinted-ink-monitor` are not copied automatically to the volume. If a previous deployment's filesystem is gone, these files may not be recoverable. If the **same browser and account** still holds the old `localStorage` preview, the home page shows **Restore searches** when server-side subscriptions are empty. This restores search URLs and custom names, not old images or scan history. Switching between guest mode and Google OAuth also changes the identity and does not migrate guest searches into the Google account.

Do not create a new volume expecting Railway to migrate data from an old container. Back up the volume before making potentially destructive changes.


## Branding and install icons

`web/icon.svg` is the canonical SecondWatch logo (white magnifying glass with clock hands, no star). The header, favicon and sign-in page use it. `/secondwatch-192.png` and `/secondwatch-512.png` are rendered as PNG from the same SVG at server startup using `@resvg/resvg-js`. The PWA manifest and Apple touch icon point at the new endpoints. After updating the PWA, an already installed home-screen shortcut may need to be removed and reinstalled to refresh its OS-managed icon.

The repository and environment variable names remain unchanged intentionally, so existing saved searches, OAuth identities, volumes, localStorage and share targets continue to work after the rebrand.
