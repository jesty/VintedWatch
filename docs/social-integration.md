# SecondWatch Auction + Feed — integrated on main

`main` includes the React-based Feed section integrated into the existing SecondWatch Node.js/TypeScript server and account system, inspired by the features and interaction of `jesty/social-engine-dev`.

## User-facing design

- The app remains **SecondWatch**, with **Actions** (current Vinted search monitoring) and **Social** (RSS/Atom timeline + personal microblogging).
- Switch sections through the ☰ menu on either page; authenticated account and session are shared.
- **Actions is unchanged functionally.** Its existing vanilla HTML frontend is intentionally retained to avoid an unnecessary scraper/UI migration. A future React migration can take place separately.
- **Social** is built with React 19 and esbuild and styled with SecondWatch's `#7446D9` purple, light backgrounds, rounded cards, icons and typography.
- Social profile, timeline, story viewer, text and media post/story creation, source discovery, native author following, source filtering and management are available under `/social`.
- Social UI strings use the existing five-language i18n catalogue; browser language and local override continue to work.

## Backend and authentication

- The existing SecondWatch HTTP server serves the precompiled Social SPA and `/api/social/*` APIs.
- **One login and one user ID** across sections. Google, Facebook and independent FIDO2/WebAuthn passkeys continue to work as before.
- Personal content is isolated under `ROOT/social/users/u_<id>.json`; existing Actions user state and `shared/searches.json` are unchanged.
- The initial implementation uses atomic JSON writes plus per-user mutation serialization, matching SecondWatch's current persistence strategy. SQLite is recommended before scaling to many concurrent users and a public social graph.
- A minimal offline timeline snapshot is cached in account-scoped browser storage. The full offline publishing queue from Social Engine is **not yet migrated**.

## External RSS/Atom readers

For an account with stable opaque ID `u_<40 hex>`:

- `/social/u/<id>/` — public, **static** HTML author profile
- `/social/u/<id>/rss.xml` — valid RSS 2.0
- `/social/u/<id>/atom.xml` — Atom 1.0
- `/social/u/<id>/feed.json` — JSON Feed 1.1
- `/social/u/<id>/post/<UUID>` — static permalink HTML for posts/stories
- `/social/media/<id>/<sha256>.webp|mp4|webm` — immutable author media

The system **materializes these files on publication/profile mutation**, with atomic writes. Public read requests serve the completed file (and ETag/304); on an unexpected missing file the server attempts a repair from the persistent source. The public paths do not require a SecondWatch session or JavaScript; external feed readers can subscribe freely. RSS entries have stable GUIDs, pubDate, canonical links and a post/story category. Uploaded video appears in RSS as an enclosure, Atom as an enclosure link, and JSON Feed as an attachment.

Uploaded images are compressed to WebP; short MP4 and WebM files are supported (15 MB per file, 200 MB per account). Public media storage is separate from the FIFO-evicted Vinted thumbnail cache.

## RSS ingestion

- Default sources come from Social Engine: Il Post, Repubblica, Gazzetta and antirez's YouTube RSS.
- Users can paste Substack publication **or article** links, Mastodon profile **or public post** links, Bluesky profile **or post** links, website or RSS/Atom URLs; the server chooses the source automatically and presents multiple candidates only if a site exposes several feeds. Tracking parameters on recognized social links are ignored so a post share follows the author, not an individual post.
- Apple Podcasts show and episode-sharing links are normalized to the show and resolved to the original public RSS via the unauthenticated Apple iTunes Lookup API. Podcast RSS feeds also work directly regardless of listening app.
- Spotify and Amazon Music show links do not reliably expose the RSS URL and are not promised as direct follows: use the original public RSS URL. No private API, simulated login or browser scraping is used.
- Bluesky presents original posts, excluding replies and reposts.
- Entries are parsed on the server, sorted by publication time and rendered within the React timeline; the first three per source form swipeable/clickable stories.
- RSS fetches have timeouts, response-size caps, redirect limits, public-network URL/DNS checks and a memory cache (five minutes for successful fetches, one minute after errors).
- Native SecondWatch authors can be followed as feed sources without the backend HTTP-fetching its own static feeds.

## Development and validation

```bash
npm install
npm run build:social
npm run typecheck
npm run check:social
npm test
node scripts/smoke-social.mjs
npm start
```

The Dockerfile compiles `social/main.tsx` during build and `npm start` ensures the bundle exists for local launches. No extra service or port is required on Railway; retain the **existing persistent volume** (`WATCH_DATA_DIR=/data`, with `VINTED_WATCH_DATA_DIR` supported as a legacy fallback) and a single Node replica.

## Before merging to production

- Review UI on Android/iOS and desktop; confirm real passkey/OAuth sign-in on both sections.
- Smoke-test public RSS/Atom with an external reader (e.g. Feedly, NetNewsWire, Miniflux or FreshRSS).
- Review and harden arbitrary external RSS fetches against DNS rebinding/SSRF before broad public deployment, and add operation-wide rate limiting for feed discovery/upload.
- Add a proper account migration/import flow for any Social Engine data previously saved only in `localStorage` on its separate domain.
- Decide whether to retain/enhance Social Engine's advanced story fonts/gradient editor, video editor and full offline publishing queue. The current `main` implementation includes working core publishing, stories and offline **reading**, not every editor detail.
- Plan moderation/content-abuse policy and persistent file backup before opening a public microblogging service.
- Consider a relational database (SQLite on Railway volume initially) for larger multiuser relationships and update consistency.

The integration was reviewed and merged into `main` (PR #1); subsequent changes were synced (PR #3). Railway production now deploys from `main`. For future changes, follow the current CI and production verification procedures.
