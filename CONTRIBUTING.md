# Development

- Requires Node.js 20+.
- Install dependencies: `npm install`
- Install Chromium: `npx playwright install chromium`
- Run locally: `npm start`
- Run tests: `npm test`
- Check types: `npm run typecheck`

## Security

Never commit `.env`, OAuth tokens, cookies, user data or cached images.
Use `.env.example` for documentation only.

## Git workflow

Open feature branches and submit pull requests to `main`.
Prefer concise, descriptive commits; e.g. `fix: deduplicate canonical search URLs`.
