# To do once the company exists

Things that were deliberately postponed because they need the company, a live iyzico merchant account, or both.

- [ ] iyzico: enter the webhook URL in the merchant panel (Settings > Merchant Settings > Merchant Notifications): `<site url>/api/payments/iyzico/webhook`. Separate setting for sandbox and live.
- [ ] iyzico: ask iyzico to enable the `X-IYZ-SIGNATURE-V3` signature format on the account (sandbox and live), then confirm in the logs that a real webhook returns 200.
- [ ] Create the business WhatsApp number and set `NEXT_PUBLIC_WHATSAPP_NUMBER` (digits only, no `+`) on Vercel; until then the thank-you page shows a fallback line instead of the WhatsApp button.
- [ ] iyzico: confirm GBP and EUR are enabled on the live merchant account.
- [ ] iyzico: confirm how foreign buyers' identity and address fields must be filled (see `docs/payments.md`, placeholders).
- [ ] Add a reconciliation job for payments stuck in `pending` (iyzico retries webhooks only a few times; the callback page is the main path until then).
- [ ] Custom SMTP for Supabase auth mail and a transactional e-mail provider (see `docs/auth.md`).
- [ ] iyzico: once the live merchant exists, fill `payments.settled_try_minor` (real settled lira amount, kurus) from the settlement data and switch `/panel/rakamlar` from the TCMB-rate estimate to the real amount (the estimate is labelled "tahmini" until then).

Until the webhook is configured, the callback page (`/api/payments/iyzico/callback`) is the only path that settles payments. That path verifies the result with iyzico server-side, so payments still work.
