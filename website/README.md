# Opportunity Tracker — customer website

Customer-facing Next.js and TypeScript preview. The existing Python admin application analyses UK6/UK7 notices and saves accepted sales opportunities to MongoDB.

## Run locally

Node.js 20.9+ (Node.js 22 LTS recommended). Configure the root repository's ignored `.env` with `MONGODB_URI` and `MONGODB_DATABASE=opportunity_tracker`. Both apps use this same database. On a hosted deployment, set the variables in the server environment. Never use a NEXT_PUBLIC_ variable for the URI.

```sh
cd website
npm ci
npm run dev
```

Open http://localhost:3000. No OpenAI key is needed on the website. It connects to MongoDB only through its server-side route. It does not fetch Find a Tender or run AI analysis.

## Data and membership

`GET /api/opportunities` reads published MongoDB `opportunities` documents, sorted by creation date descending. The database stores a complete record for the admin workflow. The public endpoint projects and validates only an opaque ID, fixed supplier sectors, estimated sale ranges and bands, period, price confidence, sourcing basis, publication timestamp and available work cities or regions. Its title is generic and derived from the fixed sector. Company names, tender titles, links, descriptions, model-generated prose, direct contact details and original award values never reach guests or guest dashboard requests. The old `/api/notices` endpoint is removed. This is a genuine server-side field restriction, not a visual mask.

A local demo account is supported through the root .env settings DEMO_LOGIN_EMAIL, DEMO_LOGIN_PASSWORD and DEMO_SESSION_SECRET (at least 32 random characters). The server validates the credentials and signs an eight-hour HttpOnly cookie. Only a valid session receives the extra contractor, offer, tender and rationale fields. Guest requests remain restricted. Registration, real paid membership and payment processing are still pending; do not deploy the shared demo account as production authentication. Signed-in bookmarks are stored in MongoDB per test account, and guest shortlists are stored in a browser cookie (up to 80). Save and remove use ordinary server POST forms, including before JavaScript hydration. Previous localStorage-only bookmarks are not migrated automatically. Prices are proposed membership prices. Estimated sales are indicative and do not guarantee orders.

The first page render reads MongoDB on the server, so cards appear in the initial HTML without relying on a browser-side request. The server feed has a 10-second deadline and browser refreshes have a 12-second deadline; errors show a retry action instead of an indefinite loading indicator. Newly saved cards appear on the next refresh. The feed requests fresh data every 30 seconds when the tab is visible and on focus; removed cards are no longer returned. No fabricated fallback data is shown. The feed currently loads all published cards for the prototype, with client-side filtering and pagination. Consider server-side pagination as volume grows.

## Tests

```sh
npm test
npm run typecheck
npm run build
```

The public projection tests validate that private company and source data are never serialized. The tests do not need an Atlas connection.

Data: Find a Tender, contains public sector information licensed under the Open Government Licence v3.0.
https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/

### Diagnose local feed loading

Open `http://localhost:3000/api/opportunities` directly. If it returns JSON with an `opportunities` array, the server can read MongoDB. If the page itself still has stale assets or client-side interaction problems, stop Next.js, run `rm -rf .next` from inside `website/`, restart `npm run dev` and hard-reload the browser. An empty array means there are no published, valid public opportunities yet. If the endpoint returns an error, inspect the server terminal and verify the root `.env` and Atlas access. Never paste database credentials into logs or issue reports.

Search forms submit GET parameters and remain functional without JavaScript. Existing database records can be backfilled from delivery addresses via `python -m opportunity_store backfill-locations` from the repository root. A region is not a specific city. New AI analyses additionally extract explicitly stated work cities with source evidence.

Contractor contact details are copied from the matching winning supplier party in the original notice, never the buyer. They are disclosed only to valid sessions. Run `python -m opportunity_store backfill-contacts` in the repository root to populate existing opportunity records without calling OpenAI.
