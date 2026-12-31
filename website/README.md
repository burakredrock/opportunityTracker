# Contract-Pulse — customer website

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

Registration and real test membership use the existing MongoDB connection. Collections `companies`, `users`, `sessions` and `saved_opportunities` are created on first write. No additional environment variables are required. The old DEMO_LOGIN_* settings are no longer used. Create an account via /register. Passwords use individually salted scrypt hashes and sessions use hashed random tokens with eight-hour HttpOnly cookies. Starter unlocks all sectors in one chosen English region and permits a region change every 30 days; Professional unlocks all nine English regions and all sectors, advanced filters and CSV export, with up to three seats including the admin. The user and company are checked on every protected request. Pending invitations count toward the seat limit; the admin can copy a one-time seven-day invitation link and remove a team member. Registration email verification and team invitation email now use Resend (see below). Each user has a separate saved shortlist. Existing demo bookmarks remain in MongoDB but are not migrated. Guest shortlists remain browser-based (up to 80). Test plans can be changed without billing. No real payment or email alerts are implemented. **Do not expose public registration commercially until production payment, stronger rate limiting, terms and privacy notices, monitoring and security review are complete.** Prices are proposed; sales estimates do not guarantee orders.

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
Set `RESEND_API_KEY` in the ignored root `.env` and restart Next.js. The default sender is `Contract-Pulse <onboarding@resend.dev>`, which Resend restricts to the account owner's address for testing. For other recipients, verify a domain in Resend and set `RESEND_FROM_EMAIL` to an address on that domain. Set `APP_URL` to the trusted site origin (defaults to `http://localhost:3000`; production requires its own HTTPS origin). Never derive verification URLs from the incoming Host header.

New and existing unverified accounts must verify email before they can sign in or receive member-only data. The confirmation link is single-use and valid for 24 hours; enter the account password to activate it. Sign in again to request a replacement link (one-minute cooldown; previous link becomes invalid). If Resend fails, the account is retained and can retry. Initial Professional team invites are sent after the administrator verifies their own email, and team registrations independently verify email; failed invitation emails expose a private manual link to the administrator. Sending requests have an eight-second timeout. A successful API response means the provider accepted the message, not guaranteed inbox delivery. Payment and opportunity alerts remain out of scope.

## Password recovery and opportunity availability

Forgot password on the sign-in page sends a one-time Resend link (30 minutes), with a neutral response for unknown accounts. Reset tokens are stored only as hashes, resend is throttled to one minute per address, and reset invalidates existing sessions. Existing email verification status is retained.

The feed and CSV enforce lifecycle and expiry server-side, including when the admin is closed. Legacy documents without expiry use a 30-day fallback. Admin management initializes lifecycle metadata, allows archive/restore, and edits accepted opportunity cards without changing the original AI history. Expired or consolidated bookmarks no longer resolve to active cards; old duplicate IDs are not remapped.

### Legal pages (production)

The footer and registration/team invitation forms link to the Privacy Policy,
Terms & Conditions and Cookie Policy. New account acceptance stores
`termsVersion` and `termsAcceptedAt`; existing acceptance records are not
retroactively changed. `/account-conditions` redirects to the terms.

The public legal operator and support address default to the confirmed
REDROCK APPS LTD details in `lib/legal.ts`. Optional LEGAL_* environment
overrides must be accurate and complete. Create and monitor the actual
`support@contract-pulse.co.uk` mailbox separately; the website does not
provision email inboxes.

These B2B documents are not a legal compliance certification. Review with UK counsel: operator identity, notices to publicly sourced
individuals (UK GDPR Article 14), lawful basis/legitimate interests assessment,
data subject request and deletion procedure, actual retention and backups,
processor agreements and international transfers, and paid subscription terms.
Review production hosting and cookie inventory. The existing first-party
session/guest shortlist cookies support requested functionality; no optional
tracking is added here. If optional cookies are added later, implement suitable
consent or an applicable exemption before enabling them.

### Stripe billing

Set `STRIPE_API_KEY=sk_test_...` in root .env and restart Next. Test mode is
automatic for a test key. If no key/mode is configured, the existing free
preview remains. If configured incorrectly, paid access is locked. Never
commit a key. On first checkout the service creates or finds the GBP prices
using deterministic lookup keys (Starter £39.99/month, £379.99/year;
Professional £69.99/month, £749.99/year). The Stripe key must allow customer,
product, price, subscription, Checkout, invoice and Billing Portal operations.
No manual product setup is needed. Stripe hosts Checkout and the billing portal.

After validating an email, the company admin chooses a plan/interval in
Membership, confirms checkout, and returns to the app. The app reads actual
Stripe subscriptions, never unlocks access solely based on a redirect or an
unverified webhook, and stores billing state per company and environment.
Starter team members outside the single administrator seat lose access on
downgrade; their account data is retained. Sector selection is required.
Active subscriptions with a paid latest invoice and a future period end grant
access. Past-due/unpaid/expired access is locked. No free trial is configured.

Local automatic billing events require the Stripe CLI:
```sh
stripe login
stripe listen --forward-to localhost:3000/api/billing/webhook
```
Set the printed `whsec_...` as `STRIPE_WEBHOOK_SECRET` and restart the website.
For hosted deployment use the HTTPS webhook URL /api/billing/webhook and its
endpoint signing secret. Subscribe to checkout.session.completed/expired,
checkout.session.async_payment_succeeded/failed, customer.subscription.created/
updated/deleted, invoice.paid/payment_failed/payment_action_required/voided/
marked_uncollectible and charge.refunded. Stripe retries failed deliveries;
handlers verify raw-body signatures and reconcile current provider state rather
than trusting event ordering. Refresh billing (or the authenticated Stripe
return route) also reconciles. Without a configured webhook, automatic renewal
or cancellation changes are not received until manually refreshed.

The admin Revenue dashboard reports synced gross invoice payments and
normalised recurring contract values by environment. It is not a Stripe payout
or net accounting ledger; refunds, fees and tax are not deducted. The portal
provides the full invoice history; the local reconciliation retrieves the latest
300 invoices per customer and retains previously synced records.

Test mode defaults to inclusive sticker prices and automatic tax disabled.
Live billing remains disabled until a live key, STRIPE_BILLING_MODE=live,
STRIPE_LIVE_APPROVED=yes, STRIPE_WEBHOOK_SECRET, STRIPE_TAX_BEHAVIOR=inclusive
or exclusive and STRIPE_AUTOMATIC_TAX=false are explicitly configured.
REDROCK APPS LTD is not VAT registered; subscription prices remain unchanged
and no VAT is charged. Verify Stripe Tax registrations, manual tax rates and
any previously opened Checkout sessions separately. Test and live subscriptions
and revenue are separate. Stripe prices have immutable tax behaviour; retain
the existing catalogue value, and review tax configuration again if VAT
registration changes. Changing price tax behaviour requires a catalogue migration.

For a successful test payment use Stripe's documented test card
`4242 4242 4242 4242` (any future expiry and any test CVC) only in test mode.
Automated test suite: `npm run test`, `npm run build`, then from the repo root
`BILLING_TEST=1 API_ONLY=1 python website_browser_test.py` (mock Stripe,
Resend and MongoDB) and `python revenue_test.py`. Do not use real card details
in test mode.

### Membership onboarding

Pricing uses a single monthly/annual switch. Registration retains the selected
plan and interval in the company record without asking again; after email
verification, an unpaid administrator sees a focused order summary. The only
way to change an unpaid selection is the optional Change plan flow; the
checkout endpoint rejects stale or mismatched order forms. Existing Stripe
subscriptions continue to use the billing portal. Team invitees verify and
enter their workspace, not checkout.

### Opportunity preferences
New Starter and Professional registrations require a primary supplier sector for recommendations only. Starter selects one English region; both plans can choose other sector interests. Existing Starter companies without a region must select one before access, with no initial cooldown. Existing sector fields and opportunity evidence remain unchanged.

**2026-12-31 — England-only launch:** membership geography follows contract work location, not contractor headquarters. Nationwide and unconfirmed work is included for all English regions; multi-region work is included once per feed. Exclusively non-English work remains stored but is hidden from customer access. No migration or Stripe price changes; companies gain optional subscriptionRegionId and regionChangedAt fields.

Member opportunity lists default to Recommended for you: primary sector first,
then other sector interests, then overlapping indicative price
ranges within those groups, then latest publication. Unknown prices are not
treated as zero. The price range is compared as displayed (not normalised across
sale periods). Other results are not hidden; explicit sorting and filters
remain available. Starter access controls are unchanged. This uses no AI calls.

### Website analytics

Analytics is enabled by default for first-party statistical measurement only.
The footer control disables it immediately and retains the objection; prior
rejections and Global Privacy Control are respected. No individual browsing
events or raw browser/session identifiers are persisted by the analytics API.
`website_traffic_daily` stores one UTC-labelled UK calendar-day rollup with page
view counters and 4096-register HyperLogLog sketches. Period reports merge the
registers, rather than adding daily unique counts (typical relative standard
error about 1.6%). Daily rollups expire after 365 days.

After deploying the aggregate-only website to all instances, check the former
consented event collection with `python traffic_migrate.py` from the repo root.
If events exist, run `python traffic_migrate.py --apply` using the configured
MongoDB replica set. It combines each batch into daily rollups and removes its
original individual events in the same transaction; neither step commits alone.
The website does not automatically migrate or delete historical records.
