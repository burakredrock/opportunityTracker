# Opportunity Tracker — customer website

Customer-facing product preview in Next.js and TypeScript. The existing Python Contract Hunter application at the repository root stays independent.

## Run locally

Use Node.js 20.9+ (Node.js 22 LTS recommended).
From the repository root:

```sh
cd website
npm ci
npm run dev
```

Open http://localhost:3000. No OpenAI API key, database, Stripe account, or environment file is required. The first live refresh may take several tens of seconds because the Find a Tender API is paginated.

Production preview:

```sh
npm run build
npm start
```

## What is included

- Home with live notice totals, recent public contract records, categories and membership information.
- Searchable, filterable, paginated UK6/UK7 feed, notice details and original public source links.
- Membership pricing (£29/£59 proposed), sign-in and registration preview screens.
- Member dashboard preview, device-only bookmarks, non-functional profile/alerts/subscription/settings screens.
- Responsive desktop and mobile layouts.

No user authentication, password transmission, database connection, payment processing, account creation, customer-matching analysis or OpenAI requests take place. Pricing is illustrative and checkout is disabled. Bookmarks use browser local storage only. The dashboard and public contract details are openly accessible in this prototype.

## Live data

`GET /api/notices` calls the public Find a Tender OCDS release package API on the Next.js server. It follows pagination, filters notices by their own UK6/UK7 document type and publication time within the last 24 hours, deduplicates notice IDs and sorts by publication time. Separate UK6 and UK7 notices for the same procurement remain visible; the unique procurement count uses OCID. The feed caches a successful snapshot for five minutes per running server, combines concurrent requests and clearly labels fallback snapshots if the API fails (up to one hour). No sample records are substituted for missing live data.

Values are the reported public contract/award values, with VAT basis indicated. Multiple contract rows are combined only when each has a comparable value with the same currency and VAT basis. Missing or mixed totals are shown as unavailable. Contract category is based on the first published CPV classification division; it is not the AI supplier sector. The public contract value is not potential sales revenue.

Future integration will use published opportunity records from the admin system, add account ownership and subscription-based access control on the server, and connect the payment provider in test mode before going live. Do not expose private contact or unpublished opportunity data through this preview API.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

Data: Find a Tender, contains public sector information licensed under the Open Government Licence v3.0.
https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/
