# SameKey

SameKey is a license-key server and seller dashboard for software sellers who need existing license keys to keep working after March 31, 2027.

Sellers import license keys and activations, then point desktop apps at `https://<host>/s/<seller_slug>`. The public endpoints match the documented activate, validate, and deactivate license API.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Local data is stored in `.pglite/`. When `DATABASE_URL` is set, SameKey uses Postgres.

## Tests

```bash
npm test
npm run test:all
npm run typecheck
npm run lint
npm run build
```

Sample import files live in `public/samples/` and are labeled sample data. They are not preloaded into seller accounts.

## Out of scope

Payments, tax, storefronts, webhooks, email sending, and custom domains are not part of v1.
