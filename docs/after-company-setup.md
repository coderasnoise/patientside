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
- [ ] Retention (task 4.10): confirm the retention periods with a lawyer (KVKK/GDPR): 90 days after the last message for people who never bought, 12 months after the service ended, which records may be kept for accounting, and the wording shown on `/account/delete`.
- [ ] Retention: decide what to do with stale unpaid ACCOUNTS (signed up, never paid, older than 90 days). The daily job only counts them (`stale_unpaid_accounts`); they are never deleted automatically.
- [ ] Retention: decide how a service period becomes 'completed'. Ended patients are only handled when NONE of their periods has status `active`; nothing in the app sets `completed` yet, so periods that simply ran out are not yet picked up (and the retention clock never starts for them).
- [ ] Retention: wire WhatsApp chat transcript deletion once the provider exists (hook: `anonymize_contact` / `run_retention` in `supabase/migrations/20260101001500_retention.sql`; the provider's conversation for the former phone number must be deleted at the same moment). Also fill `contacts.last_message_at` from inbound messages (task 3.6); until then the 90-day rule counts from `created_at`.
- [ ] Retention: watch the dry-run counts in the daily cron response for a few days, then set `RETENTION_APPLY=true` on Vercel.

Until the webhook is configured, the callback page (`/api/payments/iyzico/callback`) is the only path that settles payments. That path verifies the result with iyzico server-side, so payments still work.
