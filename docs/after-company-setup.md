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
- [ ] Retention: wire WhatsApp chat transcript deletion once the provider exists (hook: `anonymize_contact` / `run_retention` in `supabase/migrations/20260101001500_retention.sql`; the provider's conversation for the former phone number must be deleted at the same moment). Also fill `contacts.last_message_at` from inbound messages (task 3.6); until then the 90-day rule counts from `created_at`.
- [ ] Retention: watch the dry-run counts in the daily cron response for a few days, then set `RETENTION_APPLY=true` on Vercel.
- [ ] Security (task 4.11): once the company and live accounts exist, redo the `docs/operations.md` checklists on the **live** accounts: Supabase plan backups (daily backups, PITR, retention days: CHECK what the paid plan includes), one restore rehearsal into a scratch project, and the "dashboard settings before launch" list.
- [ ] Security: rotate the secrets that were created before the company existed (iyzico live keys are new anyway; also `SUPABASE_SERVICE_ROLE_KEY`, `OTP_HMAC_SECRET`, `CRON_SECRET`) and keep them in the company's password manager, not in personal accounts.
- [ ] Security: move the Supabase and Vercel projects/accounts under company-owned organizations (not personal ones), with at least two owners, and check the plan: the Supabase plan decides backups, PITR and leaked-password protection (`docs/operations.md`, sections 2 and 6).
- [ ] Security: enable leaked-password protection and set the Supabase minimum password length to 10 (the app enforces 10 characters + letter + digit); leaked-password protection depends on the plan.
- [ ] Security: roll out staff two-factor: everyone enrols at `/panel/guvenlik`, then set `REQUIRE_STAFF_MFA=true` on Vercel (`docs/auth.md`).
- [ ] Security: after a few weeks of clean CSP console reports, switch `Content-Security-Policy-Report-Only` to enforcing (`docs/operations.md`, section 1). Re-check with the live iyzico payment page (`form-action`) first.
- [ ] Security: take a legal view on health information in WhatsApp chats and staff access (KVKK special-category data; data processor agreements with Supabase, Vercel, the WhatsApp provider, iyzico).
- [ ] Lawyer summary (task 3.13): the pasted WhatsApp chat is sent to Anthropic (Claude API) to write the draft. Before staff use it with real patient chats, add Anthropic to the list of data processors above (data processing terms, transfer abroad) and create the `ANTHROPIC_API_KEY` under a company-owned Anthropic organization. Until the key is set the page says the AI draft is not set up.
- [ ] Lawyer summary: build the "Avukata gönder" e-mail once the transactional e-mail provider exists. The database is ready (`lawyer_summaries.sent_at` / `sent_to`, writable only by `service_role` and only on an approved summary); the button is disabled until then and staff copy the approved text instead.
- [ ] Legal pages (task 4.4): have the lawyer write the Terms, Privacy Policy, Cookie Policy and Distance Sales Agreement. Run `supabase/seed/draft_legal_pages.sql` once on the live project to create the DRAFT outlines (unpublished), paste the final text into the panel (`/panel/icerik/sayfalar`) and publish them. The footer and the checkout note already link to `/p/terms`, `/p/privacy`, `/p/cookies` and `/p/distance-sales`; **until a page is published its link shows "not found"**, so publish all four before launch.
- [ ] Company details: set `NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_COMPANY_ADDRESS`, `NEXT_PUBLIC_COMPANY_REG_NO` and `NEXT_PUBLIC_SUPPORT_EMAIL` on Vercel so the footer shows them (`docs/environment.md`).
- [ ] Choose the real brand name (currently the working name "Patientside") and change `SITE_NAME` in `src/lib/site/config.ts`.
- [ ] Go through `docs/site-copy-todo.md` with the owner and the lawyer; confirm or remove each claim.
- [ ] Write the cookie policy from `docs/cookies.md`; when Meta tracking (task 4.9) is added, gate it with `ConsentGate` / `hasConsent`.

Until the webhook is configured, the callback page (`/api/payments/iyzico/callback`) is the only path that settles payments. That path verifies the result with iyzico server-side, so payments still work.

## Known limitation: unpublished legal pages return HTTP 200
With Cache Components, `/p/<slug>` cannot return a real 404 for an unpublished or missing page. It returns 200 with the not-found UI and `noindex, nofollow`. A real 404 would need a DB lookup in `proxy.ts`. Footer links to legal pages stay dead until the lawyer's text is published.
