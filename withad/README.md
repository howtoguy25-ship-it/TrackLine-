# WithAd, by @aiandcodewithad

People describe a store, website or iOS app. It gets planned, built, checked and priced in front of them. They pay once for the code, and can add hosting for $29.99 a month.

## Run it on your computer

```bash
npm install
```
```bash
npm run build && npm run build:ios-preview
```
```bash
OWNER_EMAIL=you@example.com OWNER_PASSWORD=choose-a-long-one npm start
```

Open http://localhost:4000. `npm test` runs every check with stand-ins for payments and AI, so nothing is charged.

## Put it online

It runs on [Fly.io](https://fly.io/pricing): one small machine with a permanent disk. GitHub does the deploying, so nothing is installed on your phone or computer.

1. Make a Fly.io account and add a card. In the Fly dashboard, open Tokens and create an organization token.
2. In this GitHub repository: Settings > Secrets and variables > Actions > New repository secret. Add:
   - `FLY_API_TOKEN`: the token
   - `WITHAD_OWNER_EMAIL` and `WITHAD_OWNER_PASSWORD`: your login (12+ characters)
3. Actions > Put WithAd online > latest run > Re-run all jobs. It goes live at `https://aiandcodewithad.fly.dev`. If that name is taken, add a repository variable `WITHAD_APP` with another one.
4. When you have them, add these secrets and re-run: `WITHAD_AI_KEY` (writes better builds), `WITHAD_STRIPE_KEY` and `WITHAD_STRIPE_WEBHOOK_SECRET` (taking payments), `WITHAD_RESEND_KEY` plus the variable `WITHAD_MAIL_FROM` (emails).
5. In Stripe, add a webhook to `https://your-address/api/stripe/webhook` with: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`. Turn on the Customer Portal so people can cancel hosting.
6. Start with a Stripe test key and card 4242 4242 4242 4242. Switch to the live key after a test purchase works.
7. Your own domain, later: add it under Certificates in the Fly dashboard, then set the variable `WITHAD_URL` to it and re-run.

`/admin` shows members, sales and which services are switched on. The `Dockerfile` also runs on any other server with a disk; the settings are in `.env.example`.

Run one copy of the server. Its database is a single file in `DATA_DIR`; back that folder up.

## Prices

All in `server/engine/pricing.js`. Stores, sites and apps: $300 to $1,000. Scroll film builds: $1,800 to $3,000. Every line a customer sees comes from what is in their build.

## Where things are

| Folder | What |
| --- | --- |
| `server/engine` | planning, design, page writing, checks, pricing |
| `server` | accounts, builds, payments, hosting, inbox, pages |
| `client` | WithAd's own look and behaviour |
| `runtime` | the code that ships inside customers' sites, including the 3D films |
| `ios-template` | the app project every iOS build starts from |

Before launch, have someone qualified read the terms and privacy pages. They are a starting draft.
