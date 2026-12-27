# After Hours · Lantern Quay

## Local solo and online duo

Run Node.js 22.13+ (Node 24 recommended), install dependencies with `npm install`, then use `npm run dev` for the local solo static preview. `npm run build` generates the browser game and Prisma client. The production `/api/action` route provides authenticated, shared two-seat rooms through the dedicated After Hours PostgreSQL database. It uses bounded HTTP updates and polling rather than claiming a WebSocket transport. Online room keys are browser-held credentials; the invite code only allows a second seat to be reserved. Text chat is scoped to that room; voice is not included in this release.

Solo game data stays in browser storage and is not uploaded to the online database. The original and preferred website domains have independent browser-local saves. Do not clear the old site's storage if you want to keep that progress.

The online backend requires a server-only `DATABASE_URL` for a dedicated game database. The additive guarded schema setup is a separate authorized one-off, never automatically run during normal builds. Do not publish credentials or reuse an unrelated application's database. `npm run test:local` tests local persistence and `npm run test:game` tests server rules with synthetic PostgreSQL. The original Cloudflare Worker and schema remain source/reference; no private hosting identifiers or hosted room data are included.

The supplied audio assets and original Third-party Three.js/Lucide notices remain preserved. Local solo ships its authored rules to the browser and is not an anti-cheat multiplayer edition. Server-side online rules perform authenticated, authoritative actions and shared state updates.
