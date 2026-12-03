# Payments (iyzico Checkout Form, sandbox)

## Flow
1. `/checkout/pay` (after the consent freshness gate) shows the package and a Pay button.
2. `startPaymentAction` (server action): user id from the session, package and amount read from the DB
   (`getPackagePrice`), verified-phone contact required. It inserts a `payments` row (`pending`) with the
   admin client, calls iyzico **initialize**, stores `provider_token`, and redirects to iyzico's hosted `paymentPageUrl`.
3. iyzico POSTs `token` to `${NEXT_PUBLIC_SITE_URL}/api/payments/iyzico/callback`. The route uses no cookies: it finds the
   row by token, calls iyzico **retrieve** with that token, compares `conversationId`/`basketId`, `paidPrice` and
   `currency` with OUR row, then conditionally updates (`where status = 'pending'`, so repeats are no-ops).
   It always answers `303 -> /checkout/result?payment=<id>`.
4. `/checkout/result` reads the row through the user's session (RLS) and shows paid / confirming / failed.
   Service-period creation (2.10) and the webhook (2.9) are NOT done here; a payment left `pending` (iyzico unreachable,
   or `fraudStatus` 0 = in review) is for the webhook to settle.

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
