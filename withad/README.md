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

1. Use a host that runs a server and has a persistent disk. `Dockerfile` works anywhere; `render.yaml` sets it up on Render. A static host will not work.
2. Fill in the settings listed in `.env.example`. `APP_URL` must be your real https address.
3. In Stripe, add a webhook to `https://your-domain/api/stripe/webhook` with these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`. Turn on the Customer Portal so people can cancel hosting.
4. Buy a build yourself with a test key and card 4242 4242 4242 4242. Then switch to the live key.
5. Log in as the owner. `/admin` shows members, sales, and which services are switched on.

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
