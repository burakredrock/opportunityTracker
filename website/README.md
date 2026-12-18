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

Registration and real test membership use the existing MongoDB connection. Collections `companies`, `users`, `sessions` and `saved_opportunities` are created on first write. No additional environment variables are required. The old DEMO_LOGIN_* settings are no longer used. Create an account via /register. Passwords use individually salted scrypt hashes and sessions use hashed random tokens with eight-hour HttpOnly cookies. Starter unlocks one chosen sector and permits a change every 30 days; Professional unlocks all sectors, advanced filters and CSV export, with up to three seats including the admin. The user and company are checked on every protected request. Pending invitations count toward the seat limit; the admin can copy a one-time seven-day invitation link and remove a team member. Registration email verification and team invitation email now use Resend (see below). Each user has a separate saved shortlist. Existing demo bookmarks remain in MongoDB but are not migrated. Guest shortlists remain browser-based (up to 80). Test plans can be changed without billing. No real payment or email alerts are implemented. **Do not expose public registration commercially until production payment, stronger rate limiting, terms and privacy notices, monitoring and security review are complete.** Prices are proposed; sales estimates do not guarantee orders.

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

## Registration email — Resend
Set `RESEND_API_KEY` in the ignored root `.env` and restart Next.js. The default sender is `Opportunity Tracker <onboarding@resend.dev>`, which Resend restricts to the account owner's address for testing. For other recipients, verify a domain in Resend and set `RESEND_FROM_EMAIL` to an address on that domain. Set `APP_URL` to the trusted site origin (defaults to `http://localhost:3000`; production requires its own HTTPS origin). Never derive verification URLs from the incoming Host header.

New and existing unverified accounts must verify email before they can sign in or receive member-only data. The confirmation link is single-use and valid for 24 hours; enter the account password to activate it. Sign in again to request a replacement link (one-minute cooldown; previous link becomes invalid). If Resend fails, the account is retained and can retry. Initial Professional team invites are sent after the administrator verifies their own email, and team registrations independently verify email; failed invitation emails expose a private manual link to the administrator. Sending requests have an eight-second timeout. A successful API response means the provider accepted the message, not guaranteed inbox delivery. Payment and opportunity alerts remain out of scope.

## Password recovery and opportunity availability

Forgot password on the sign-in page sends a one-time Resend link (30 minutes), with a neutral response for unknown accounts. Reset tokens are stored only as hashes, resend is throttled to one minute per address, and reset invalidates existing sessions. Existing email verification status is retained.

The feed and CSV enforce lifecycle and expiry server-side, including when the admin is closed. Legacy documents without expiry use a 30-day fallback. Admin management initializes lifecycle metadata, allows archive/restore, and edits accepted opportunity cards without changing the original AI history. Expired or consolidated bookmarks no longer resolve to active cards; old duplicate IDs are not remapped.

### Legal pages (product preview)

The footer and registration/team invitation forms link to the Privacy Policy,
Terms & Conditions and Cookie Policy. New account acceptance stores
`termsVersion` and `termsAcceptedAt`; existing acceptance records are not
retroactively changed. `/account-conditions` redirects to the terms.

Set `LEGAL_OPERATOR_NAME`, `LEGAL_OPERATOR_ADDRESS`, and
`LEGAL_CONTACT_EMAIL` in the root .env or deployed server environment. If
incorporated, also configure `LEGAL_COMPANY_NUMBER` and
`LEGAL_COMPANY_JURISDICTION`. Use the real legal operator and monitored mailbox.
Incomplete identity is explicitly labelled preview on legal pages.

These B2B preview documents are not final commercial legal advice. Before public
launch, review with UK counsel: operator identity, notices to publicly sourced
individuals (UK GDPR Article 14), lawful basis/legitimate interests assessment,
data subject request and deletion procedure, actual retention and backups,
processor agreements and international transfers, and paid subscription terms.
Review production hosting and cookie inventory. The existing first-party
session/guest shortlist cookies support requested functionality; no optional
tracking is added here. If optional cookies are added later, implement suitable
consent or an applicable exemption before enabling them.
