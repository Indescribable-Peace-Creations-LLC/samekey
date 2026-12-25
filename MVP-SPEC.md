# MVP-SPEC.md — Lemon Squeezy license-key server

Written Dec 24, 2026 (PT). Build contract: `CONSTRAINTS.md` in this folder. Raw source snapshots saved under `sources/`.
Nothing has been built, deployed, bought, or posted.

Evidence labels: **[V]** verified on the official Lemon Squeezy docs today. **[P]** stated in Lemon Squeezy's official migration starter prompt on the digital-fulfillment page, which says "Follow the LS details below where LS's docs say less". **[3P]** third-party claim. **[D]** our design decision. **[GAP]** still unverified.

---

## 1. Brand name options and positioning

| # | Name | Why |
|---|---|---|
| 1 | **Keycarry** (recommended) | Says the job: carry your existing keys over unchanged. Short, easy to say, no Lemon Squeezy trademark in the name. |
| 2 | **SameKey** | Promises customers keep the same key they already have. |
| 3 | **Keyharbor** | Keys find a safe harbor after the shutdown. |

Name availability (domains, trademarks, existing products) has **not** been checked. Check before any purchase; buying a domain needs Forrest's approval.

**Positioning:** "Keep every Lemon Squeezy license key working after March 31, 2027. Import your keys and activations, then change one base URL in your app."
- Audience: indie software, plugin, and game sellers who issued Lemon Squeezy license keys.
- Promise: original keys, limits, and activation IDs preserved; LS-compatible activate/validate/deactivate; full export anytime (the trust point raised repeatedly on Indie Hackers).
- Price: $12/mo flat, below Keyhaven's planned $29/mo for 1,000 active licenses.
- Use "Lemon Squeezy" only to describe compatibility; never in the name, logo, or domain.

**Why now [V]:** Lemon Squeezy stops processing payments on March 31, 2027 (https://www.lemonsqueezy.com/blog/saying-goodbye-to-lemon-squeezy). "Managed Payments does not deliver files, links, or license keys." and "After that date, license keys, files, and links hosted on Lemon Squeezy will become inaccessible." The same page says: "If it matches the Lemon Squeezy License API, your software only needs a new base URL." (https://docs.lemonsqueezy.com/migration/digital-fulfillment)

---

## 2. Verified License API compatibility contract

Sources (fetched Dec 24, 2026):
- About: https://docs.lemonsqueezy.com/api/license-api
- Activate: https://docs.lemonsqueezy.com/api/license-api/activate-license-key
- Validate: https://docs.lemonsqueezy.com/api/license-api/validate-license-key
- Deactivate: https://docs.lemonsqueezy.com/api/license-api/deactivate-license-key
- Tutorial: https://docs.lemonsqueezy.com/guides/tutorials/license-keys
- Migration starter prompt: https://docs.lemonsqueezy.com/migration/digital-fulfillment

### 2.1 Transport
- Host today: `https://api.lemonsqueezy.com`; HTTPS only. [V]
- Requests must include `Accept: application/json`. POST bodies "should be sent with the `Content-Type: application/x-www-form-urlencoded` header." [V]
- The migration prompt says a replacement should "Accept form-encoded and JSON bodies." [P] → accept both.
- "Like LS, require no auth and allow any origin, but rate-limit by IP." [P] → no auth, CORS `*`. Exact LS CORS headers not observed. [GAP]
- Responses are always JSON. [V]
- Rate limit: "API calls are rate limited to 60 requests per minute." [V] Scope (per IP or per key) and the 429 body are not documented. [GAP]

### 2.2 Endpoints and parameters

| Endpoint | Parameter | Required | Notes |
|---|---|---|---|
| `POST /v1/licenses/activate` | `license_key` | Yes | The license key to activate. [V] |
| | `instance_name` | Yes | Label for the new instance. [V] |
| `POST /v1/licenses/validate` | `license_key` | Yes | [V] |
| | `instance_id` | No | If included, validates that instance; otherwise validates the key and returns `"instance": null`. [V] |
| `POST /v1/licenses/deactivate` | `license_key` | Yes | [V] |
| | `instance_id` | Yes | "The instance ID returned when activating a license key." [V] |

Our URLs: `POST https://<host>/s/<seller_slug>/v1/licenses/{activate|validate|deactivate}`. The seller's base URL is `https://<host>/s/<seller_slug>`. [D]

Example request [V]:
```
curl -X POST https://api.lemonsqueezy.com/v1/licenses/activate \
  -H "Accept: application/json" \
  -d "license_key=38b1460a-5104-4067-a91d-77b872934d51" \
  -d "instance_name=Test"
```

### 2.3 Response objects

`license_key` object [V]:
```json
{
  "id": 1,
  "status": "active",
  "key": "38b1460a-5104-4067-a91d-77b872934d51",
  "activation_limit": 1,
  "activation_usage": 5,
  "created_at": "2021-01-24T14:15:07.000000Z",
  "expires_at": null
}
```
`status` is one of `inactive`, `active`, `expired`, `disabled`. [V]
Timestamp caveat: the API reference examples use `2021-01-24T14:15:07.000000Z`, while the tutorial examples use `2021-03-25 11:10:18`. Emit the ISO form; clients should not depend on format. [V both forms exist]

`instance` object [V]:
```json
{ "id": "47596ad9-a811-4ebf-ac8a-03fc7b6d2a17", "name": "Test", "created_at": "2021-04-06T14:15:07.000000Z" }
```
The instance `id` is the instance's `identifier` UUID, not its numeric row id. [V: license key instance object page]

`meta` object [V]:
```json
{
  "store_id": 1,
  "order_id": 2,
  "order_item_id": 3,
  "product_id": 4,
  "product_name": "Example Product",
  "variant_id": 5,
  "variant_name": "Default",
  "customer_id": 6,
  "customer_name": "John Doe",
  "customer_email": "john@example.com"
}
```
(The docs page masks the example email; the field is a string.) LS tells developers to check `store_id`, `product_id` and/or `variant_id` in the client. [V tutorial] Keys have no variant ID, so variant values come from the product record the seller configures. [P]

### 2.4 Success responses (HTTP 200) [V shapes]

Activate:
```json
{ "activated": true, "error": null, "license_key": { ... }, "instance": { ... }, "meta": { ... } }
```

Validate:
```json
{ "valid": true, "error": null, "license_key": { ... }, "instance": { ... } , "meta": { ... } }
```
`instance` is `null` when no `instance_id` was sent. [V]

Deactivate:
```json
{ "deactivated": true, "error": null, "license_key": { ... }, "meta": { ... } }
```
No `instance` object, because the instance is deleted and `activation_usage` drops. [V tutorial]

### 2.5 Errors

Documented status codes [V]: `400` "An error occurred. See the error field for details." · `404` "An item could not be found." · `422` "A required field was invalid or missing." Errors return a 4XX status and an `error` field.

| error string (exact) | Status | When [V] |
|---|---|---|
| `license_key not found.` | 404 | Key doesn't exist. |
| `instance_id not found.` | 404 | `instance_id` doesn't belong to the key; deactivate, and validate when `instance_id` is sent. |
| `This license key is disabled.` | 400 | Key disabled. |
| `This license key is expired.` | 400 | Key expired. |
| `This license key's subscription is not active.` | 400 | Subscription past due, unpaid, or incomplete. Activate only. |
| `This license key has reached the activation limit.` | 400 | No activations left. Activate only. |

Documented activate error example (limit reached) [V] — includes `license_key` and `meta`, no `instance`:
```json
{
  "activated": false,
  "error": "This license key has reached the activation limit.",
  "license_key": { "id": 1, "status": "active", "key": "38b1460a-5104-4067-a91d-77b872934d51", "activation_limit": 5, "activation_usage": 5, "created_at": "2021-01-24T14:15:07.000000Z", "expires_at": null },
  "meta": { "store_id": 1, "order_id": 2, "order_item_id": 3, "product_id": 4, "product_name": "Lemonade", "variant_id": 5, "variant_name": "Default", "customer_id": 6, "customer_name": "John Doe", "customer_email": "john@example.com" }
}
```

404 body [P]: "with only the flag and `error` in the body", e.g. `{ "valid": false, "error": "license_key not found." }`.

Behavior rules from the migration prompt [P]:
- "`validate` and `deactivate` fail when the key or `instance_id` isn't found, or the key is disabled or expired."
- "`activate` also fails at the activation limit, or when the subscription is `incomplete`, `incomplete_expired`, `past_due` or `unpaid`".
- "Two activations at the same moment must not both get past the limit."
- "Match keys case-insensitively, like LS."
- "422 for missing fields, and 200 with `error: null` on success."

### 2.6 Decisions where LS is undocumented [D]
- 422 body: `{ "<flag>": false, "error": "license_key is required." }` (field name + " is required."). Exact LS 422 text unknown. [GAP]
- 400 disabled/expired/subscription bodies: include `license_key` and `meta`, mirroring the documented limit-reached example.
- 429 body: `{ "error": "Too many requests." }` plus `Retry-After`.
- Precedence when several errors apply: 422 (missing fields) → 404 key → 404 instance → disabled → expired → (activate) subscription inactive → (activate) limit reached.
- Leading/trailing whitespace on `license_key` is trimmed.

### 2.7 Open verification gaps
1. **No dashboard CSV export for license keys.** EDD's migration doc says "Lemon Squeezy doesn't offer a CSV export for license keys" and points to the List all license keys API [3P]; LicenseManager's guide says "Lemon Squeezy's dashboard exports orders, not keys." [3P] No official page confirming or denying a license CSV export was found. A real seller account check is needed.
2. Exact 422 response body and message text. [GAP]
3. Exact bodies for 400 disabled/expired and for 404s on the live LS API (only the limit-reached 400 example is published). [GAP]
4. Whether LS really accepts JSON request bodies (only the migration prompt says a replacement should). Harmless: we accept both. [GAP]
5. CORS headers and rate-limit scope/429 body on LS. [GAP]
6. Case-insensitive matching is from the migration prompt, not the API reference. [P]
7. Whether `activation_limit: 0` appears in real data (docs say null or 0 = unlimited). [V docs]
8. Subscription-linked keys: the license key object has no subscription status field, so "subscription not active" state must be set by the seller or inferred from `status: expired` on import. [D]

Close gaps 2–5 with a side-by-side comparison against the live LS License API using a seller's own test key **before March 31, 2027**, and before any public "drop-in compatible" claim. That needs a real LS store/test key from Forrest; do not create accounts.

---

## 3. Importer spec

### 3.1 What sellers can export [V fields]
`GET /v1/license-keys` (JSON:API, Bearer API key, filters `store_id`, `order_id`, `order_item_id`, `product_id`, `status`; `page[size]` max 100). Source: https://docs.lemonsqueezy.com/api/license-keys/list-all-license-keys and https://docs.lemonsqueezy.com/api/license-keys

Each `data[]` item: `type: "license-keys"`, `id` (string), `attributes`:
`store_id`, `customer_id`, `order_id`, `order_item_id`, `product_id`, `user_name`, `user_email`, `key`, `key_short`, `activation_limit` (null or 0 = unlimited), `instances_count`, `disabled`, `status`, `status_formatted`, `expires_at`, `created_at`, `updated_at`.
Note: the attribute text says `disabled` "Has the value true", but the example shows `"disabled": 0`. Accept boolean and 0/1. [V]

`GET /v1/license-key-instances` (filter `license_key_id`). Source: https://docs.lemonsqueezy.com/api/license-key-instances/list-all-license-key-instances and https://docs.lemonsqueezy.com/api/license-key-instances

Each item: `type: "license-key-instances"`, `id`, `attributes`: `license_key_id`, `identifier` ("This is the instance_id returned when activating a license key."), `name`, `created_at`, `updated_at`. [V]

Migration guidance [V/P]: "Keep the original key values, activation limits, and activation IDs so existing keys still work."

### 3.2 Accepted inputs
1. **Keys JSON**: a `GET /v1/license-keys` response body, or an array of such page bodies, or a bare array of `data` items.
2. **Instances JSON**: same shapes for `GET /v1/license-key-instances`.
3. **Keys CSV** (our flat format, header names chosen to match LS attributes):
   `id,key,activation_limit,disabled,status,expires_at,created_at,user_name,user_email,store_id,customer_id,order_id,order_item_id,product_id`
   Required: `key`. `id` optional (generated if absent; needed to link instances).
4. **Instances CSV**: `license_key_id,identifier,name,created_at`. Required: `license_key_id`, `identifier`.
5. **Our export JSON** (round trip): `{ "format": "keycarry-export-v1", "products": [...], "license_keys": [...], "instances": [...] }`.

Auto-detect by content (JSON vs CSV) and by fields (`type`/columns). Show the detected type in the preview so the seller can correct it.

Seller instructions shown on the import page: create an API key in Lemon Squeezy (Settings → API), then request `GET https://api.lemonsqueezy.com/v1/license-keys?page[size]=100&page[number]=N` for each page and `GET https://api.lemonsqueezy.com/v1/license-key-instances?page[size]=100&page[number]=N`, save the responses, and upload them. Include a copyable curl example. Never ask the seller to paste their LS API key into our app in v1.

### 3.3 Normalization
- `key`: keep exact string; match duplicates on lowercase.
- `activation_limit`: `null`, `0`, `""` → unlimited (stored NULL); positive integer kept; otherwise row error.
- `disabled`: `true`/`1`/`"1"`/`"true"` → disabled; `status: "disabled"` also → disabled.
- `status: "expired"` → expired even if `expires_at` is null (subscription expired).
- Dates: ISO 8601 and `YYYY-MM-DD HH:MM:SS` (treat as UTC); store ISO.
- Instance `identifier` stored as the public instance id.

### 3.4 Preview and commit
- Preview table: totals for keys and instances; counts will-import / duplicate / skipped / error; per-row reason list (first 100 rows shown, rest summarized).
- Product mapping: auto-match `product_id` → product `ls_product_id`; otherwise seller picks a product or creates one inline.
- Confirm writes in one transaction (or batched D1 `batch` calls with an import id so a failure can be rolled back by import id).
- Result screen: imported, duplicates, skipped, errors, with a link to Keys filtered to this import.
- Re-import: duplicates skipped, never overwritten (seller edits win).
- No emails sent.

---

## 4. Seller dashboard UX

- **Overview `/app`**: cards for keys, activations, disabled, expired, API calls (7 days); setup checklist (create product → import keys → import activations → copy base URL → ship app update).
- **Import `/app/import`**: drag-drop or paste; detected format; product mapping; preview; Confirm; result. Sample files linked.
- **Keys `/app/keys`**: search, product filter, status filter, paginated table (key short form, customer email, product, usage/limit, expiry, status). Mobile: card list.
- **Key detail `/app/keys/:id`**: full key with copy, customer, product, limit edit, expiry edit, disable/enable, subscription-inactive toggle, instances table with per-instance deactivate, reset activations, delete key.
- **Export `/app/export`**: "Download JSON", "Download keys CSV", "Download activations CSV". Copy: "Export everything, anytime."
- **Settings `/app/settings`**: base URL + copy; curl snippets for the three endpoints using the seller's base URL; products list with LS ID fields; sign out.
- Tone: plain, calm, migration-focused. Deadline reminder: "Lemon Squeezy-hosted keys become inaccessible after March 31, 2027. Ship your app update early."

---

## 5. Free-tier architecture

- **Runtime:** one Cloudflare Worker (free plan: 100,000 requests/day per earlier research) serving the JSON API and static assets. [D]
- **Database:** Cloudflare D1 (SQLite). Tables:
  - `sellers(id, email UNIQUE, password_hash, slug UNIQUE, created_at)`
  - `sessions(id_hash, seller_id, expires_at)`
  - `products(id, seller_id, name, ls_store_id, ls_product_id, ls_variant_id, product_name, variant_name)`
  - `license_keys(id, seller_id, product_id, ls_id, key, key_lower, activation_limit NULL, disabled, expired_flag, subscription_inactive, expires_at, created_at, customer_id, customer_name, customer_email, order_id, order_item_id, store_id, import_id)` with UNIQUE(seller_id, key_lower)
  - `instances(id, license_key_id, identifier UNIQUE per key, name, created_at)`
  - `imports(id, seller_id, created_at, summary_json)`
  - `rate_limits(ip, window_start, count)` or Cloudflare's rate limiting binding if available on free.
- **Atomic activation:** single `INSERT ... SELECT ... WHERE` that inserts only if count < limit (or limit is NULL), then check rows written. [D]
- **Frontend:** static HTML/CSS/JS (or the framework Grok Build defaults to) calling `/api/app/*` with the session cookie.
- **Alternative if Grok Build cannot target Workers:** any free-tier host with a persistent database; keep the same routes and contract.
- **Cost:** $0 hosting. Creating a Cloudflare account/deploying publicly is a launch step for Forrest to approve; no domain purchase.
- **Security:** PBKDF2 password hashing, HttpOnly Secure cookies, bound SQL parameters, output escaping, 5 MB import cap, per-IP rate limit on public license endpoints and login.

---

## 6. Pricing and Phase 2

- **$12/mo flat**, up to ~1,000 active licenses. 17 sellers × $12 = **$204/mo**. (22 sellers at $9, or 11 at $19, also clear $200.)
- Billing is manual/off-app in v1 (no payment integration). Any Stripe/Paddle account creation needs Forrest's approval.
- Launch target: late January 2027; sellers were advised to start migrating by mid-January; hard stop March 31, 2027.

**Phase 2 backlog**
1. Stripe / Paddle webhook key issuance for new sales (signed webhooks, idempotent handlers, key email).
2. Digital file delivery and secure download links.
3. Customer portal for end customers to see keys and deactivate devices.
4. Optional direct import using the seller's LS API key (stored encrypted), plus sync until March 31, 2027.
5. Signed offline license tokens and grace periods.
6. Subscription status sync from Stripe subscription events.
7. Self-serve billing for the $12/mo plan.

---

## 7. Grok Build implementation prompt (ready to use)

```
Build the MVP of "Keycarry", a hosted license-key server that keeps Lemon Squeezy license keys working after Lemon Squeezy shuts down on March 31, 2027. Work in a new project. Do not buy anything, create paid accounts, add payment processing, or publish publicly.

Follow constraint-driven-development and audit-build-live-qa:
1. First read CONSTRAINTS.md and MVP-SPEC.md in full (attached / in the project root). Copy CONSTRAINTS.md into the project root unchanged. Every change must trace to a numbered requirement there.
2. Phase 1 audit: if the project already has files, list them and read every related file before editing. Write a 3-bullet audit summary (files read, how current logic works, where changes go).
3. Implement requirements R1–R56 in CONSTRAINTS.md. The License API contract in MVP-SPEC.md section 2 is exact: paths POST /s/:slug/v1/licenses/activate, /validate, /deactivate; form-encoded and JSON bodies; response fields activated/valid/deactivated, error, license_key, instance, meta; status codes and error strings exactly as listed. Preserve imported key strings, LS key ids, activation limits, and instance identifiers.
4. Stack: Cloudflare Workers + D1 (SQLite), static dashboard. If you cannot target Workers, use an equivalent free-tier stack with a persistent database and keep the same routes.
5. No shortcuts: no stubs, TODO/FIXME, fake data standing in for logic, skipped or weakened tests, disabled linters/type checks, or swallowed errors. Sample files must be labeled sample data and must not be preloaded into real accounts.
6. Out of scope: payments, tax, storefront, affiliates, webhooks, file delivery, customer portal, email sending, custom domains.
7. Tests: write unit tests for parsers and normalization, and HTTP contract tests for every endpoint and every case in the CONSTRAINTS.md test plan, including the parallel-activation test and the rate-limit test. Run the build and the full suite; report results.
8. Live QA: start the app, open it in a real browser, and at 390x844, 375x812 and 1280x800 visit every route, click every interactive element, and submit every form with valid and invalid input, including the full flow: sign up → create product → import samples → view keys → disable/enable → public validate/activate/deactivate via curl → export → sign out → signed-out checks. Confirm zero console errors and zero unexpected failed network requests (list any expected 4xx from contract tests). Check layout and save screenshots.
9. If anything fails, find the root cause, fix it, and re-run the whole QA pass.
10. Before finishing, grep the diff for TODO|FIXME|XXX|stub|placeholder|not implemented|.skip(|eslint-disable|ts-ignore and resolve each hit. Tick SC1–SC24 in CONSTRAINTS.md with evidence.
11. Finish with a report: audit summary, what was built, test results, QA pass/fail table, criteria checklist, screenshots, the preview URL, and any contract item you could not implement exactly. Do not publish to production.
```
