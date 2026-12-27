# After Hours · Lantern Quay

## Public local-save test
Run Node.js 22.13+ (Node 24 recommended), then `npm run dev`. The local test saves progress on this browser/device; it does not create or join multiplayer rooms or sync between devices. Clearing the site's browser storage removes those saves. `npm run build` generates `dist/public` for Vercel. `npm run test:local` runs local-storage checks.

The Cloudflare Worker and its schema are retained as portable source/reference, but no private hosting identifiers, hosted room data, or credentials are included. The public build does not deploy that database or WebSocket server. The original game source contains the supplied audio assets; the original Three.js and Lucide notices are preserved in `play/THREE-LICENSE.txt` and `play/LUCIDE-LICENSE.txt`. Existing root license remains unchanged; third-party works retain their own notices. A browser-local game ships its mystery rules to the client, so it is not an anti-cheat multiplayer build.
