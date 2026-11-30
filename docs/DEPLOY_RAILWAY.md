# Deploy your own SecondWatch on Railway

SecondWatch is a single-service, self-hostable web app with two sections: **Feed** (follow sources, publish posts) and **Auction** (monitor saved Vinted searches). Each Railway installation must have its **own persistent volume, public HTTPS domain, session secret and user data**. It does not share accounts or data with the hosted demonstration instance.

> **Availability:** The GitHub repository is currently private. This guide is ready for its future public release, but a working public **Deploy on Railway** button will only be available after an official Railway template is created and published. No template URL has been assigned yet.

## Public-repository template blueprint

Create a template through the [Railway template composer](https://docs.railway.com/templates/create) once the GitHub repository is public.

| Setting | Value |
| --- | --- |
| Template name | SecondWatch — Your Feed & Auction |
| Source type | **GitHub repository**, not a prebuilt image |
| Source repository | `https://github.com/jesty/VintedWatch` |
| Branch | **Public release branch.** Use `main` only after the tested Feed/Auction code is deliberately released there; during preparation the current implementation is on `feature/social-react-integration`. |
| Root directory | `/` |
| Build | Detect the repository's root `Dockerfile` automatically (Playwright v1.58.0 browsers included) |
| Start | Dockerfile's `CMD ["npm","start"]` |
| Public networking | **HTTP**, generate an HTTPS `*.up.railway.app` domain |
| Volume | Attach **one persistent volume** to the app service, mounted at `/data` |
| Service replicas | **1** (the scanner and device-pairing state are single-process) |

Configure **service variables** in the template editor:

| Variable | Value | Notes |
| --- | --- | --- |
| `PUBLIC_URL` | `https://${{RAILWAY_PUBLIC_DOMAIN}}` | Railway substitutes the hostname of **the user's newly created service**. A bare hostname is not enough. |
| `SESSION_SECRET` | `${{secret(64)}}` | Railway template secret generator; every installation needs an independent strong secret. |
| `WATCH_DATA_DIR` | `/data` | Must exactly match the persistent volume mount point. |
| `OPEN_BROWSER` | `0` | No interactive browser launch on a server. |
| `SCAN_INTERVAL_SECONDS` | `180` | Optional starting scan cadence. |
| `SCAN_DELAY_SECONDS` | `5` | Optional delay between scans. |

**What is `SESSION_SECRET`?** SecondWatch uses it to cryptographically sign and verify the browser's authenticated session cookie. It is not a passkey, not a password and not stored in a user's device; each deployment must generate its own random value. **Keep it unchanged across restarts/redeploys:** rotating it signs users out (previous cookies become invalid) but does not erase the stored profiles, watches or passkeys. Store it as a secret, never in the GitHub repository.

**Do not copy** the production `SESSION_SECRET`, OAuth secrets, credentials, data volume or account files into the template. Do not set `VINTED_WATCH_ALLOW_GUEST_REMOTE=1`; production access should require passkeys. Do not configure Google or Facebook for new installs. Avoid adding `.env` files containing secrets to the repository.

Railway defines `RAILWAY_PUBLIC_DOMAIN` as a hostname, not a full URL, and can generate a per-installation secret with `${{secret(64)}}`. The app uses `PUBLIC_URL` to validate secure WebAuthn origins, relying-party IDs and signed cookies. **Generate the public domain before deploying and check the variable resolves**.

### Why the volume is required

The app writes JSON, image caches, public profile files, uploaded media and passkey metadata to the application data directory. These files are **not** safely stored in a stateless Docker container. The default `src/multi-store.ts` path uses `WATCH_DATA_DIR` first, then the legacy `VINTED_WATCH_DATA_DIR` (to preserve older installations), then Railway's `RAILWAY_VOLUME_MOUNT_PATH`, then a local development directory.

A missing/misconfigured volume risks data loss during redeployment. Back up the volume before upgrades; also back up the **stable** `SESSION_SECRET` securely. Do not use multiple replicas with the same JSON store.

### First-use verification

1. Deploy from the newly public GitHub source with the HTTPS domain and persistent volume attached.
2. Open the **new** `PUBLIC_URL`; expect the public homepage, not the unauthenticated guest Auction interface.
3. Choose **Create account with a passkey**; enroll it on the new domain, then sign out and sign back in.
4. Save an Auction search and follow a Feed source. Publish a small post, then redeploy **the same service** and verify all data persists.
5. Check **Devices**, register an additional passkey if available, and test account recovery with the registered credential.
6. Verify the app is running as **one replica** and keep volume backups enabled as appropriate for the Railway plan.

**Important limitations:** If you change the public hostname, existing passkeys may no longer work because the WebAuthn relying-party ID changes. A Railway redeployment does not migrate account data between completely separate installations. OAuth Google/Facebook remain a *recovery-only* migration path for historical instances and are not necessary for newly deployed personal instances.

## Publish the actual one-click template

After the repository is made public and a release branch contains this version:

1. Go to [Railway Templates](https://railway.com/templates) / your workspace's templates editor and create a template with the single GitHub service above. **Do not clone an existing production service's credentials or data.**
2. Set the volume, service variables, generated domain and service configuration.
3. Test the template by deploying it into a **fresh separate Railway project**, creating a passkey and verifying persistence after redeploy.
4. Publish the template. Railway will provide its **real template URL** and deployment button embed code.
5. Only then add the official **Deploy on Railway** button to `README.md` and the SecondWatch public homepage. Do not invent a URL or point a deployment button at the production instance.

### Repository branch caution

The active development and current Railway deployment use `feature/social-react-integration`. This guide is being committed **only to that branch**; `main` remains untouched. Publishing the repository does not automatically make a template pointed at `main` run the current feature code. A separate, explicit release/merge decision is required before switching the template source to `main`.

Documentation: [Create Railway template](https://docs.railway.com/templates/create), [Template best practices](https://docs.railway.com/templates/best-practices), [Railway variables](https://docs.railway.com/variables/reference), [Volume persistence](https://docs.railway.com/volumes).
