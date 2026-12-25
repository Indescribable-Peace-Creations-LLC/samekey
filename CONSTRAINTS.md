# CONSTRAINTS.md — Lemon Squeezy license-key server (MVP v1)

Project: Sunset-App Replacement Micro-SaaS #1. Working brand: **Keycarry** (see MVP-SPEC.md; name not cleared).
Written: Dec 24, 2026 (PT). Follows `constraint-driven-development`; QA follows `audit-build-live-qa`.
Companion spec: `MVP-SPEC.md` (API contract, importer, architecture, build prompt).
Status: spec only. Nothing built, deployed, bought, or posted.

Legend: **[V]** verified against official Lemon Squeezy docs on Dec 24, 2026. **[P]** from Lemon Squeezy's official migration starter prompt ("Follow the LS details below where LS's docs say less"), not the API reference. **[D]** our design decision where LS behavior is undocumented.

---

## Requirements (one line each)

### Public site and seller accounts
1. `/` is a public landing page: what it does (keep Lemon Squeezy license keys working after March 31, 2027), $12/mo flat, "Export everything anytime", Sign up / Sign in links, and a compatibility note that names Lemon Squeezy only descriptively.
2. `/signup` creates a seller account with email + password (password hashed with PBKDF2 or better); duplicate email shows a clear error.
3. `/login` signs a seller in; wrong credentials show a generic error without revealing which field was wrong.
4. `/logout` ends the session; every `/app/*` route and `/api/app/*` endpoint redirects or returns 401 when signed out.
5. Sessions use an HttpOnly, Secure, SameSite=Lax cookie; passwords and session tokens are never logged or returned in responses.

### Products
6. A seller can create, rename, and list products; each product has optional `ls_store_id`, `ls_product_id`, `ls_variant_id`, `product_name`, and `variant_name` used to fill `meta`.
7. Each seller gets a public base URL shown in the dashboard as `https://<host>/s/<seller_slug>`, so the three License API paths sit directly under it.

### Importer
8. `/app/import` accepts a Lemon Squeezy `GET /v1/license-keys` JSON:API response (one page or an array of pages), pasted or uploaded.
9. The importer accepts a Lemon Squeezy `GET /v1/license-key-instances` JSON:API response (one page or an array of pages) and links each instance to its key by `license_key_id`.
10. The importer accepts our documented flat CSV for keys and our documented flat CSV for instances (column lists in MVP-SPEC.md), including quoted fields, commas inside quotes, CRLF, and a UTF-8 BOM.
11. Import is a two-step flow: parse → preview (counts: will import, duplicates, skipped, errors, with row-level reasons) → explicit Confirm; nothing is written before Confirm.
12. Import keeps the original key string exactly, the original LS license key `id`, `activation_limit` (null or 0 = unlimited), `disabled`, `status`, `expires_at`, `created_at`, and customer name/email.
13. Import keeps each instance's `identifier` as the `instance_id` returned to software, plus its `name` and `created_at`.
14. Re-importing the same file is idempotent: existing keys (matched case-insensitively within the seller) are counted as duplicates and not overwritten; existing instances (same `identifier`) are skipped.
15. The importer never sends email to anyone.
16. Import assigns each key to a product: by matching `product_id` to a product's `ls_product_id`, or to a product the seller picks in the preview.
17. Instances whose `license_key_id` is not in the file or the database are reported as skipped with the reason, never silently dropped.

### License API compatibility (public, no auth)
18. `POST /s/:slug/v1/licenses/activate` accepts `license_key` (required) and `instance_name` (required) as `application/x-www-form-urlencoded` and as JSON, and returns the LS success shape with HTTP 200.
19. `POST /s/:slug/v1/licenses/validate` accepts `license_key` (required) and optional `instance_id`; without `instance_id` it returns `"instance": null`.
20. `POST /s/:slug/v1/licenses/deactivate` accepts `license_key` and `instance_id` (both required), deletes that instance, lowers `activation_usage`, and returns the LS success shape with no `instance` object.
21. Keys are matched case-insensitively [P]; the stored key string is returned unchanged in `license_key.key`.
22. Unknown key → HTTP 404 with body containing only the result flag (`activated`/`valid`/`deactivated`: false) and `"error": "license_key not found."` [P for body shape].
23. `instance_id` that does not belong to the key (validate with `instance_id`, and deactivate) → HTTP 404 with only the flag and `"error": "instance_id not found."` [V message, P body shape].
24. Disabled key → HTTP 400, flag false, `"error": "This license key is disabled."`, with `license_key` and `meta` included [V message; D body extras].
25. Expired key (status `expired`, or `expires_at` in the past) → HTTP 400, flag false, `"error": "This license key is expired."` [V message].
26. Activate on a key marked subscription-inactive → HTTP 400, `"activated": false`, `"error": "This license key's subscription is not active."` [V: activate only].
27. Activate when `activation_limit` is a positive number and current instances ≥ limit → HTTP 400, `"activated": false`, `"error": "This license key has reached the activation limit."`, including `license_key` and `meta` [V].
28. Missing or empty required field, or unparseable body → HTTP 422 with the result flag false and an `error` string [V status; D body].
29. Successful responses return `"error": null` and HTTP 200 [P].
30. `license_key` object in responses has exactly `id` (number), `status` (`inactive`|`active`|`expired`|`disabled`), `key`, `activation_limit`, `activation_usage`, `created_at`, `expires_at`; timestamps are ISO 8601 like `2021-01-24T14:15:07.000000Z`.
31. `instance` object has exactly `id` (the UUID identifier), `name`, `created_at`.
32. `meta` has `store_id`, `order_id`, `order_item_id`, `product_id`, `product_name`, `variant_id`, `variant_name`, `customer_id`, `customer_name`, `customer_email`; unknown values are `null`, never omitted.
33. `status` is computed: `disabled` if disabled; else `expired` if expired; else `active` if it has ≥1 instance; else `inactive`.
34. License endpoints require no authentication and answer CORS preflight (`OPTIONS`) and add `Access-Control-Allow-Origin: *` on responses [P: "require no auth and allow any origin"].
35. Two simultaneous activations on the last free slot cannot both succeed (atomic limit check) [P].
36. License endpoints are rate limited per IP (default 60 requests/minute, matching LS's documented 60/min [V]); over the limit returns HTTP 429 with a JSON `error` [D; LS's 429 body is undocumented].
37. An unknown `:slug` returns HTTP 404 JSON, not an HTML page.
38. `GET` on a license endpoint returns HTTP 405 with `Allow: POST` [D].

### Seller dashboard
39. `/app` shows totals: keys, active instances, disabled keys, expired keys, and license API calls in the last 7 days.
40. `/app/keys` lists keys with search (key, email, name), filters (product, status), and pagination (25 per page).
41. `/app/keys/:id` shows key details, customer, product, limit, usage, expiry, status, and its instances (name, identifier, created).
42. Seller can disable and re-enable a key.
43. Seller can set or clear a key's expiry date and change its activation limit (blank = unlimited).
44. Seller can mark or unmark a key's subscription as inactive (drives requirement 26).
45. Seller can deactivate one instance, or reset (remove all) activations for a key, with a confirmation step.
46. Seller can create a key manually (UUID v4 key, product, limit, expiry, customer name/email).
47. Seller can delete a key, with confirmation; its instances are deleted too.
48. `/app/export` downloads all of the seller's keys and instances as JSON (our documented round-trip format) and as two CSVs, at any time.
49. `/app/settings` shows the base URL with copy buttons and ready-to-paste curl examples for activate, validate, and deactivate, plus account email and sign out.
50. `/app/import` links a downloadable sample keys JSON, sample instances JSON, and sample CSVs built from the documented LS example objects (clearly labeled sample data).
51. Every dashboard page has navigation: Overview, Keys, Import, Export, Settings, Sign out.

### Quality and operations
52. All input is validated server-side; SQL uses bound parameters only; CSV/JSON import is size-limited (5 MB) with a clear error above the limit.
53. Imported and displayed text is rendered as text (no HTML injection from key names, instance names, or customer names).
54. Layout works at 390x844, 375x812, and 1280x800 with no horizontal overflow.
55. Pages ship a visible version string (e.g., footer `v0.1.0`) so the live version can be read from the site.
56. Hosting stays on free tiers; no paid service, domain, or payment processor is added.

## Out of scope (v1)
- Payments, checkout, billing, subscriptions for our own $12/mo plan (handled manually / later).
- Tax, merchant-of-record duties, invoices, refunds.
- Storefront, checkout links, lemon.js overlay replacement.
- Affiliates.
- Webhooks of any kind (Lemon Squeezy, Stripe, Paddle) and automatic key issuance for new sales.
- Digital file delivery, download links, customer portal for end customers.
- Signed/offline licenses and grace periods.
- Calling the Lemon Squeezy API with a seller's API key (sellers export themselves and upload).
- Syncing deactivations back to Lemon Squeezy.
- Custom domains, teams/multi-user accounts, email sending (including password reset by email).
- Using "Lemon Squeezy" in the product name, logo, or domain.

## Edge cases
- Empty import: empty file, `{"data": []}`, CSV with only a header → preview says "No license keys found", Confirm disabled, nothing written.
- Duplicate keys: same key twice in one file; key already in the database; same key differing only by case → counted as duplicates, first occurrence kept, existing record untouched.
- Malformed CSV/JSON: invalid JSON, truncated file, missing `key` column, wrong file type, binary file, unclosed quote → preview shows a readable error and row numbers; no partial write.
- Instances file imported before keys file → instances reported as unmatched; importing keys then re-importing instances succeeds.
- `activation_limit` null, 0, empty string → unlimited; non-numeric → row error.
- `disabled` as `0`/`1`, `true`/`false`, `"true"`/`"false"` → parsed consistently.
- Dates: ISO 8601 with `Z`, and `YYYY-MM-DD HH:MM:SS` (seen in LS tutorial examples) → both parsed; invalid date → row error.
- Activation limit reached → 400 with the exact LS message; limit unlimited never returns this.
- Disabled key → 400 on activate, validate, deactivate.
- Expired key → 400 on activate, validate, deactivate; a key whose `expires_at` passes after import becomes expired without a dashboard edit.
- Unknown `instance_id`, or an `instance_id` belonging to a different key → 404 `instance_id not found.`
- Deactivating the same instance twice → second call 404 `instance_id not found.`
- Key with surrounding whitespace from a pasted request → trimmed before lookup [D].
- Rate limit exceeded → 429 JSON; dashboard stays usable.
- Very long `instance_name` (> 255 chars) → 422 [D].
- Script-like text in names (`<script>`, `=cmd` in CSV) → displayed inert; CSV export prefixes formula-leading cells with `'`.
- Signed-out visitor opening `/app`, `/app/keys`, `/app/import`, `/app/export`, `/app/settings` → redirected to `/login`; `/api/app/*` → 401.
- First run (no products, no keys) → empty states with a link to Import; returning seller → data persists.
- Mobile 390x844 and 375x812, desktop 1280x800: tables scroll within their container or stack as cards; dialogs fit the screen.
- Slow network: buttons show a pending state and cannot double-submit.
- Seller A cannot read, edit, or export Seller B's keys (IDs guessed in URLs → 404).

## Success criteria (checkable)
- [ ] SC1 (R1): `/` loads with headline, $12/mo, Sign up and Sign in links.
- [ ] SC2 (R2–R5): signup, login, logout work; signed-out `/app/*` redirects to `/login`; signed-out `/api/app/*` returns 401.
- [ ] SC3 (R6–R7): product created appears in list; settings shows `/s/<slug>` base URL.
- [ ] SC4 (R8–R17): each of the four sample inputs (keys JSON, instances JSON, keys CSV, instances CSV) previews correct counts and imports after Confirm; re-import reports all duplicates and changes no counts.
- [ ] SC5 (R11): database row counts are unchanged after preview and before Confirm.
- [ ] SC6 (R18–R20, R29–R32): curl activate/validate/deactivate with form bodies return 200 and JSON whose keys match the LS examples exactly (checked by an automated contract test).
- [ ] SC7 (R18): the same three calls with JSON bodies return identical results.
- [ ] SC8 (R21): activating an upper-cased copy of a stored lower-case key succeeds.
- [ ] SC9 (R22–R28): each error case returns the documented status and exact `error` string (contract test table).
- [ ] SC10 (R13, R19–R20): an imported instance's `identifier` validates and deactivates as `instance_id`.
- [ ] SC11 (R33): status values match the rule for inactive, active, expired, disabled keys.
- [ ] SC12 (R34): `OPTIONS` preflight returns 2xx with `Access-Control-Allow-Origin: *`.
- [ ] SC13 (R35): 10 parallel activations on a key with 1 slot left produce exactly 1 success.
- [ ] SC14 (R36): request 61 within a minute from one IP returns 429 JSON.
- [ ] SC15 (R37–R38): unknown slug → 404 JSON; GET → 405.
- [ ] SC16 (R39–R47, R51): every dashboard action works and persists after reload.
- [ ] SC17 (R48): export downloads; re-importing the exported JSON into a fresh account reproduces the same keys and instance identifiers.
- [ ] SC18 (R52–R53): 6 MB upload rejected with message; `<script>` in an instance name renders as text.
- [ ] SC19 (R54): no horizontal overflow at 390x844, 375x812, 1280x800; screenshots saved.
- [ ] SC20 (R55): version string visible in footer.
- [ ] SC21: zero console errors and zero uncaught exceptions on every route at every viewport.
- [ ] SC22: zero unexpected failed network requests (4xx/5xx). Expected failures are only the contract-test error responses and the signed-out 401/redirect checks, each listed in the QA report.
- [ ] SC23: build and full automated test suite pass; grep of the diff for `TODO|FIXME|XXX|stub|placeholder|not implemented|\.skip\(|eslint-disable|ts-ignore` has no unresolved hits.
- [ ] SC24 (R56): no paid service, domain, or payment account created.

## Test plan

### Automated
- Unit: CSV parser (quotes, CRLF, BOM, unclosed quote), JSON:API parser (single page, page array, empty), limit/disabled/date normalization, status computation, timestamp formatting.
- Contract tests (HTTP against local dev server) for each endpoint × each case:
  - activate: success; JSON body; case-different key; limit reached; disabled; expired; subscription inactive; unknown key; missing `license_key`; missing `instance_name`; empty body; garbage body; long `instance_name`; parallel activations.
  - validate: success without `instance_id` (`instance: null`); success with imported `instance_id`; unknown key; unknown instance; instance of another key; disabled; expired; missing `license_key`.
  - deactivate: success (no `instance` in body, usage decremented, status becomes `inactive` when last instance removed); repeat → 404; unknown key; unknown instance; disabled; expired; missing `instance_id`.
  - cross-cutting: CORS preflight, unknown slug, GET → 405, rate limit.
- Auth/tenant tests: signed-out redirects and 401s; seller isolation.

### Browser (real browser tool, preview and then live URL)
Routes: `/`, `/signup`, `/login`, `/app`, `/app/products` (or products panel), `/app/keys`, `/app/keys/:id`, `/app/import`, `/app/export`, `/app/settings`, a 404 page.
Forms: signup (valid, duplicate email, invalid email, short password); login (valid, wrong password); product create/rename (valid, empty name); import (each sample file, empty file, malformed JSON, malformed CSV, duplicates, instances before keys, oversized file); key edit (limit number, blank limit, expiry set, expiry clear, invalid date); manual key create (valid, missing product); confirm dialogs for reset activations, delete instance, delete key (confirm and cancel).
Interactive elements: every nav link, search box, each filter, pagination next/prev, copy buttons, disable/enable toggle, subscription-inactive toggle, export JSON/CSV buttons, sample download links, sign out.
Flows: new seller → product → import → see keys → open key → disable → public validate returns disabled → enable → public activate → instance appears → deactivate from dashboard → export → sign out → signed-out route check.
For each route and viewport (390x844, 375x812, 1280x800): console messages, network requests, layout screenshots.
Public endpoints are exercised with curl from the same host the browser uses, and results pasted into the QA report.

### Report
Phase 1 audit summary, build/test result, pass/fail table (page/element, viewport, console errors, network errors), criteria checklist SC1–SC24 with evidence, screenshot paths.
