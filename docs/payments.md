# Payments (iyzico Checkout Form, sandbox)

## Flow
1. `/checkout/pay` (after the consent freshness gate) shows the package and a Pay button.
2. `startPaymentAction` (server action): user id from the session, package and amount read from the DB
   (`getPackagePrice`), verified-phone contact required. It inserts a `payments` row (`pending`) with the
   admin client, calls iyzico **initialize**, stores `provider_token`, and redirects to iyzico's hosted `paymentPageUrl`.
3. iyzico POSTs `token` to `${NEXT_PUBLIC_SITE_URL}/api/payments/iyzico/callback`. The route uses no cookies: it finds the
   row by token, calls iyzico **retrieve** with that token, compares `conversationId`/`basketId`, `paidPrice` and
   `currency` with OUR row, then settles through the RPCs below (repeats are no-ops).
   It always answers `303 -> /checkout/result?payment=<id>`.
4. `/checkout/result` reads the row through the user's session (RLS) and shows paid / confirming / failed.
   For a succeeded payment it is the thank-you page: package name, access end date (`service_periods`, RLS), the promise "We will message you within 24 hours of your payment." and a
   "Message us on WhatsApp" button (`https://wa.me/<NEXT_PUBLIC_WHATSAPP_NUMBER>?text=Hello, I just paid for <package>.`, built by `src/lib/whatsapp/link.ts`; no personal or health data in the text).
   If the number is missing/invalid the button is replaced by "We will contact you on WhatsApp shortly."
   A payment left `pending` (iyzico unreachable, or `fraudStatus` 0 = in review) is for the webhook to settle.

## Settlement (tasks 2.9-2.11): ONE path for callback and webhook
`settlePayment` (`src/lib/payments/settle.ts`): load the row, call iyzico **retrieve**, `decidePayment` (unchanged), then exactly one of two
`SECURITY DEFINER` RPCs (migration `20260101000500_settle_payment.sql`, executable only by `service_role`):
- `settle_payment_success(payment_id, provider_payment_id, paid_at default clock_timestamp())`, one transaction: `SELECT ... FOR UPDATE` on the
  payment; already `succeeded` -> `{"status":"already_settled","service_period_id"}` with no change; otherwise marks it `succeeded`
  (`provider_payment_id`, `paid_at`, `failure_reason = null`), inserts the `service_periods` row (`starts_at = paid_at`,
  `ends_at = paid_at + duration_days`, `active`) with `ON CONFLICT (payment_id) DO NOTHING` (UNIQUE(payment_id) = a duplicate can never create a
  second period) and sets the contact `lead -> patient`. Returns `settled`, `not_found`, `conflict` (another payment already owns that
  `provider_payment_id`, nothing changes) or `not_settleable`.
- `fail_payment(payment_id, reason)`: moves only a `pending` row to `failed` (else `{"status":"unchanged"}`).
- **Decision:** a late success may settle `pending`, `failed` or `abandoned` payments (we may have marked one failed after a timeout/iyzico hiccup),
  but NOT `failed` with `failure_reason` `amount_mismatch` or `fraud_rejected`, and not `disputed`. The TypeScript layer mirrors this: such rows are not re-retrieved;
  other `failed` rows are re-verified with iyzico like pending ones.
- Duplicate protection (2.11): row lock + `already_settled` + UNIQUE(payment_id) on periods + UNIQUE(provider_payment_id) (caught as `conflict`).

## Webhook (task 2.9)
`POST ${NEXT_PUBLIC_SITE_URL}/api/payments/iyzico/webhook`, JSON body, handled in `src/app/api/payments/iyzico/webhook/route.ts`.
**Set this exact URL in the iyzico merchant panel** (docs: Settings > Merchant Settings > Merchant Notifications, HTTPS required;
Turkish panel: Ayarlar > Firma Ayarlari > Isyeri Bildirimleri):

    ${NEXT_PUBLIC_SITE_URL}/api/payments/iyzico/webhook

Preview deployments: Vercel Deployment Protection blocks iyzico's server-to-server POST. The panel URL is one fixed string, so for a preview
append `?x-vercel-protection-bypass=<VERCEL_AUTOMATION_BYPASS_SECRET>` to the URL you enter in the panel (the same mechanism
`getIyzicoCallbackUrl` uses for the callback; it is not added automatically because the panel URL is set by hand). Never do this for production.
Remember the panel holds one notification URL per merchant, so sandbox and live need their own merchant accounts' settings.

Handling, in order:
1. Read JSON; unparseable/missing signed fields -> 400 (no DB access).
2. Verify header `X-IYZ-SIGNATURE-V3` with a constant-time comparison; invalid/missing -> **401, no DB access, no iyzico call**.
3. Not (`iyziEventType = CHECKOUT_FORM_AUTH` and `status = SUCCESS`) -> 200 and ignored (a FAILURE notification never changes state; only retrieve/callback decide failures).
4. Find the payment by `token` (fallback: `paymentConversationId` = our payment id), then run the SAME retrieve + `decidePayment` + RPC settlement as the callback.
   The payload is never trusted for amount or status.
5. 200 for settled / already settled / unknown payment / ignored; **503** if iyzico retrieve is unreachable or answered unparseably; **500** on DB errors (so iyzico retries); 503 if env is missing.
Logs contain only the outcome label and our payment id (no secrets, tokens, card data).

Signature (HPP / Checkout Form format): `hex(HMAC-SHA256(key = secretKey, data = secretKey + iyziEventType + iyziPaymentId + token + paymentConversationId + status))`.
Payload fields: `paymentConversationId, merchantId, token, status, iyziReferenceCode, iyziEventType, iyziEventTime, iyziPaymentId`.
Statuses: FAILURE, SUCCESS, INIT_THREEDS, CALLBACK_THREEDS, BKM_POS_SELECTED, INIT_APM, INIT_BANK_TRANSFER, INIT_CREDIT, PENDING_CREDIT, INIT_CONTACTLESS.
Event types: CHECKOUT_FORM_AUTH, BANK_TRANSFER_AUTH, BKM_AUTH, BALANCE, CONTACTLESS_AUTH, CONTACTLESS_REFUND, CREDIT_PAYMENT_AUTH, CREDIT_PAYMENT_PENDING, CREDIT_PAYMENT_INIT, PWI_TKN_FUND, PWI_TKN_AUTH, PWI_TKN_THREEDS_AUTH.

## Decisions
- **No `iyzipay` npm package.** Signing is ~15 lines of `node:crypto` plus `fetch`; it is fully unit-testable and avoids
  a dependency whose maintenance/runtime compatibility (Next 16 server runtime) we could not verify. (Not evaluated against the npm registry.)
- **Hosted page redirect, not `checkoutFormContent`.** The docs return both a base64 HTML `checkoutFormContent` and a
  `paymentPageUrl`. We redirect to `paymentPageUrl` (must be https on `*.iyzipay.com`/`*.iyzico.com`, else the payment is
  marked failed `no_payment_page_url`). We never inject provider HTML/script into our page.
- Callback URL is built from the fixed `NEXT_PUBLIC_SITE_URL`, never from request headers.
- Amounts: minor units -> `"120.50"` strings; iyzico's returned `paidPrice` is converted back to minor units (rounded) for comparison.
- Failure reasons stored in `payments.failure_reason`: `iyzico_<errorCode>`, `amount_mismatch` (also used for conversationId/basketId
  mismatch), `fraud_rejected`, `payment_status_not_success`, `initialize_error`, `no_payment_page_url`, `token_save_error`.

## Documentation consulted (2026-12-03)
- https://docs.iyzico.com/llms.txt (index)
- https://docs.iyzico.com/en/payment-methods/checkoutform (+ `/cf-implementation.md`)
- https://docs.iyzico.com/en/payment-methods/checkoutform/cf-implementation/cf-initialize.md
- https://docs.iyzico.com/en/payment-methods/checkoutform/cf-implementation/cf-retrieve.md
- https://docs.iyzico.com/en/getting-started/preliminaries/authentication/hmacsha256-auth (IYZWSv2)
- https://docs.iyzico.com/en/getting-started/preliminaries/live-vs-sandbox.md (sandbox `https://sandbox-api.iyzipay.com`, live `https://api.iyzipay.com`)
- https://docs.iyzico.com/en/getting-started/preliminaries/sandbox.md

Endpoints (POST, JSON): initialize `/payment/iyzipos/checkoutform/initialize/auth/ecom`, retrieve `/payment/iyzipos/checkoutform/auth/ecom/detail`.
IYZWSv2: `Authorization: IYZWSv2 base64("apiKey:<k>&randomKey:<r>&signature:<hex hmac-sha256(secret, r + uriPath + body)>")`, plus `x-iyzi-rnd: <r>`.

- https://docs.iyzico.com/en/advanced/webhook.md (webhook format, signature, retries)
- https://docs.iyzico.com/sss/webhook.md (TR FAQ: panel setup, signature activation)
- https://docs.iyzico.com/en/advanced/fraud-notifications.md (listed in the index, NOT read)

## Assumptions NOT confirmed (no live call was possible)
- **Signing known-answer test:** the docs publish example signatures but not the secret key, so tests are self-consistent
  (plus an RFC 4231 HMAC vector), not an official vector.
- The docs do not say whether the query string is part of `uri.path` (we sign the path only; we use no query strings).
- Initialize docs list `currency` as TRY, USD, EUR, GBP, NOK, CHF; TRY/GBP/EUR are covered. Whether our merchant account is enabled for GBP/EUR is unknown.
- **Foreign buyers:** the docs mark `buyer.identityNumber`, `registrationAddress`, `city`, `country` and `billingAddress` as required and say nothing about
  foreigners. We send placeholders from `src/lib/payments/iyzico/placeholders.ts` (identity `11111111111`, Istanbul/Turkey). Unknown whether iyzico accepts them for our account.
- Decimal format: the docs state no rules; we send two decimals (`"120.50"`).
- `gsmNumber` format is unspecified; we send E.164 (`+447...`). `enabledInstallments: [1]` (single payment) is our choice.
- Retrieve `paymentStatus` values are not documented (only an example `SUCCESS`). We require `status = success`, `fraudStatus = 1`, matching
  ids/amount/currency, a `paymentId`, and `paymentStatus` (when present) equal to `SUCCESS`.
- The exact callback body is only documented as containing `token`; we read only `token`.
- Sandbox URL of `paymentPageUrl` host is assumed to be under `iyzipay.com` (docs example: `sandbox-cfpayment.iyzipay.com`).

### Webhook assumptions (not confirmed live)
- **No official signature test vector:** the docs give no example secret/signature for the HPP format, so tests are self-consistent with the documented concatenation.
- **V3 must be enabled per account:** the docs say `X-IYZ-SIGNATURE-V3` needs the webhook-signature feature activated by iyzico (entegrasyon@iyzico.com). Until it is, no signature arrives and every webhook is answered 401. The older `X-Iyz-Signature`/`-V2` headers are deliberately NOT accepted.
- **HMAC key:** the docs' Node sample uses `secretKey` as both HMAC key and as the first part of the data; the HPP sample was only described, not seen verbatim. If live signatures never verify, test key-only vs key+data first.
- **Retry policy is self-contradictory in the docs:** first notification 10-15 s after the payment, then every 15 minutes until a `2xx`, and also "stops after 3 attempts". Hence our 5xx only when a retry can help; a payment still `pending` after that is not recovered automatically (a reconciliation job would be a later task).
- The docs show no JSON example for the Checkout Form format; field types are assumed (`iyziPaymentId` and `iyziEventTime` numeric, accepted as number or string; ids above 2^53 would lose precision after `JSON.parse`).
- Whether the webhook `token` equals the `token` returned by initialize, and `paymentConversationId` our `conversationId`, is assumed from the field names.
- Whether a webhook fires for fraud-review approvals (`fraudStatus` 0 -> 1), and what `fraud-notifications` carries, is unknown; a payment in review stays `pending` and a 200 is returned for it.
- Only an iyzico-originated TLS request is assumed; we do not IP-allowlist (iyzico publishes no IPs in the pages read).
- The webhook may reach us before or at the same time as the browser callback: both run the same locked RPC, so the second sees `already_settled`.

## Abandoned payments (task 2.14)
The `payments` row is created when the buyer clicks Pay. If iyzico never confirms it, it stays `pending`.
`public.abandon_stale_payments(p_older_than interval default '2 hours')` (migration `20260101000600_abandoned_payments.sql`, `SECURITY DEFINER`, `service_role` only)
moves `pending` payments older than the interval to `abandoned` with `failure_reason = 'abandoned_timeout'` and returns the count; it touches nothing else and is idempotent.
`GET /api/cron/daily` (the ONE Vercel cron, see below) runs it; `GET /api/cron/abandon-payments` still exists and runs the same job on its own (manual runs, backwards compatibility).
Both require `Authorization: Bearer <CRON_SECRET>` (constant-time compare, `src/lib/cron/auth.ts`; 401 wrong/missing, 503 if `CRON_SECRET` is unset).
A late success (callback or webhook) can still settle an `abandoned` payment. A payment abandoned after 2 hours of waiting can therefore also be settled later; this is intended.
The view `public.abandoned_payment_leads` prepares the staff screen (Sprint 3), see `supabase/README.md`.

## Daily cron (task 4.7)
`vercel.json` has ONE cron: `/api/cron/daily` at 03:00 UTC (Vercel Hobby allows only a few daily crons; Vercel sends the Bearer secret automatically when `CRON_SECRET`
is set on the project, and crons only run on production deployments). The route runs two independent jobs, each in its own try/catch so one failure never stops the other
(`src/lib/cron/jobs.ts`):
1. `abandon_stale_payments` (above).
2. **TCMB FX rates:** `fetch https://www.tcmb.gov.tr/kurlar/today.xml` (10 s timeout, no cache), parse GBP and EUR (`src/lib/fx/tcmb.ts`) and insert them into `public.fx_rates`
   under the date written INSIDE the XML (on weekends/holidays TCMB serves the previous business day, so that day's row already exists and nothing changes).
   Existing rows are never overwritten (`ignoreDuplicates`), so a rate typed by an admin on `/panel/rakamlar/kurlar` (source `manual`) wins.
   We use `ForexBuying / Unit` (the conservative buying rate). The file is published around 15:30 Istanbul time, so the 03:00 UTC run stores the previous day's rate.
The response is JSON `{ ok, jobs: { abandonPayments, fxRates } }` with fixed result codes only (`rpc_failed`, `tcmb_unreachable`, `tcmb_http_error`, `tcmb_no_date`, `tcmb_no_rates`, `db_failed`, `unexpected`), never secrets;
HTTP 500 when any job failed so the run is marked failed in Vercel.

## Estimated lira revenue (tasks 4.7, 4.8)
Revenue on `/panel/rakamlar` is shown in TL as an **estimate**: the real settled lira amount is only known with the live iyzico merchant (`payments.settled_try_minor` is reserved for it; nothing writes it yet).
- Rate rule (SQL `admin_month_numbers` and TypeScript `src/lib/fx/rates.ts` agree): the latest `fx_rates` row **on or before the payment's Istanbul calendar day** (weekend/holiday fallback, no age limit); TRY payments count as they are; rounding is half up on `amount_minor x rate`.
- A currency with no usable rate is never converted: the page shows per-currency original totals and a "Kur eksik" notice instead of a TL total.
- Disputed payments (flag or status `disputed`) are reported on their own line and never enter the revenue.
- Month = calendar month in Europe/Istanbul (`?ay=YYYY-MM`). Lawyer cost (always TRY) is summed by `assigned_at` in the month.
- `GET /api/panel/payments-export?from=YYYY-MM-DD&to=YYYY-MM-DD` (admin only; 401 not signed in, 404 for non-admins; max 366 days; Istanbul day boundaries) streams a UTF-8 CSV with BOM. Text cells that start with `= + - @` TAB or CR get a leading apostrophe. It contains personal data (name, e-mail, phone).
