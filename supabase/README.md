# Supabase schema

## Migrations
SQL files in `supabase/migrations/` are applied in filename order (`<timestamp>_<name>.sql`).
Never edit an applied migration; add a new one. `20260101000000_schema_v1.sql` creates the
enums, tables, helper functions (`is_staff()`, `is_admin()`), grants and RLS policies.
All tables have RLS enabled; `anon`/`authenticated` start with no privileges and get narrow grants.
`service_role` bypasses RLS (used by webhooks / server code for payments and service periods).

## Database tests
Tests run against a throwaway database on a plain local PostgreSQL (no Supabase needed).
`supabase/tests/bootstrap.sql` stubs the roles, `auth.users` and `auth.uid()`; it is test-only.
Each test file creates `test_<random>`, applies bootstrap + all migrations, and drops it afterwards.

    TEST_DATABASE_URL='postgresql://postgres@localhost:54329/postgres?host=/tmp/pgtest' pnpm test:db

The URL must point to a superuser connection that can `CREATE DATABASE`. Without
`TEST_DATABASE_URL` the DB tests are skipped with a console message (`pnpm test` stays green).

## Design decisions
- **Contacts self-update:** patients and staff share the `authenticated` role, so column grants
  cannot tell them apart. Column grants exclude `id`/`created_at`/`updated_at`, and a
  `BEFORE UPDATE` trigger limits non-staff callers to `full_name`, `country`, `email`.
- **Payments / service_periods updates:** enforced with column grants (`disputed`; assignment and
  first-message columns) plus staff-only UPDATE policies. A patient's UPDATE touches 0 rows.
- **Staff visibility of catalogue:** staff (employee and admin) can also read inactive packages/prices;
  anon and patients see active ones only. Only admins write.
- **Inactive staff** (`active = false`) lose all staff access (helpers check `active`).
- **Lawyer cost** lives in `lawyer_assignments`; patients/anon have no policy, so they get zero rows.
- Deleting contacts/periods is admin-only and fails on rows still referenced by payments/periods (no cascade).

## Sample package data (local only)
`supabase/seed/sample_packages.sql` inserts three clearly fake `SAMPLE – ...` packages with placeholder
GBP/EUR/TRY prices. Real contents and prices are still undecided by the business, so this file is **not a
migration and must never be applied to production**. It is idempotent. Apply it after the migrations:

    psql "$LOCAL_DATABASE_URL" -f supabase/seed/sample_packages.sql

`supabase/tests/sample-packages.test.ts` loads it after the migrations and checks anon visibility.

## Phone verification codes
`20260101000100_phone_verifications.sql` adds `phone_verifications` (server only: RLS on, no policies, no grants to `anon`/`authenticated`; only `service_role` uses it). Only an HMAC of the code is stored.

### Atomic send / verify (`20260101000200_phone_code_functions.sql`)
`public.start_phone_code(user, phone, code_hash, expires_at)` and `public.verify_phone_code(user, phone, code_hash)`
are `SECURITY DEFINER` (`search_path = ''`) and executable **only by `service_role`** (revoked from public/anon/authenticated).
- start: per-user advisory lock, then max 1 code / 60 s and 5 / hour; returns `sent` or `rate_limited` (+ `retry_after_seconds`). Earlier unconsumed codes are invalidated in the same transaction.
- verify: locks the latest row, returns `no_code | expired | locked | wrong (+remaining_attempts) | phone_in_use | ok`. On `ok` it consumes the code and links the contact in the same transaction (lead contact with `user_id` null gets linked; user's own contact gets the phone; otherwise a new `lead` contact is inserted). If the number belongs to another user, nothing is consumed or linked (`phone_in_use`).

## Applied to the hosted project

`schema_v1` was applied to the Supabase project (eu-central-1). Checked there: RLS is enabled on all 7 public tables, and `anon` can only read `packages` and `package_prices`.

Security advisor note (WARN, intentional): `public.is_staff()` and `public.is_admin()` are `SECURITY DEFINER` and callable by `authenticated` through `/rpc`. The policies need them, and they only return the caller's own role information.

Not yet checked on the hosted project: row-level behaviour with real JWTs (tables are empty). Do this with seed data and real auth users in Sprint 2.

## Consent records
`20260101000300_consent_records.sql` adds `consent_records`, an append-only audit of the checkout boxes (one row per box shown, granted true/false, with `text_version` from `src/lib/consent/texts.ts`). RLS: patients select own rows, staff select all; no insert/update/delete for `anon`/`authenticated`, so only `service_role` (server action) writes.

## Payment settlement
`20260101000500_settle_payment.sql` adds `public.settle_payment_success(payment_id, provider_payment_id, paid_at)` and `public.fail_payment(payment_id, reason)` (`SECURITY DEFINER`, `search_path = ''`, `service_role` only). Settlement locks the payment row, is idempotent (`already_settled`), creates exactly one `service_periods` row (`ends_at = paid_at + duration_days`, UNIQUE(payment_id)), promotes `lead` contacts to `patient`, and refuses `amount_mismatch`/`fraud_rejected`/`disputed` payments. Details: `docs/payments.md`. Tests: `supabase/tests/settle-payment.test.ts`.

## Abandoned payments
`20260101000600_abandoned_payments.sql` adds `public.abandon_stale_payments(p_older_than interval default '2 hours')` (`SECURITY DEFINER`, `search_path = ''`, `service_role` only): `pending` payments older than the interval become `abandoned` (`failure_reason = 'abandoned_timeout'`); returns the count, idempotent. Called daily by `/api/cron/abandon-payments` (see `docs/payments.md`). A late success may still settle an `abandoned` payment.

View `public.abandoned_payment_leads` (`security_invoker = true`, `select` for `authenticated` only) joins abandoned payments with the contact (`full_name`, `email`, `phone_e164`, `payment_followup_consent`, `created_at`) and the package name. RLS of the caller applies: staff see all rows, a patient only their own.
**Rule: staff may only CONTACT an abandoned-payment lead when `payment_followup_consent` is true.** The view lists everyone so staff can see the volume, but any message/call must be gated on that flag (enforce it in the Sprint 3 UI/actions).
Tests: `supabase/tests/abandoned-payments.test.ts`.

## Staff roles and lockout protection
`20260101000700_staff_guard.sql` adds a `BEFORE UPDATE OR DELETE` trigger on `public.staff`:
- **Last active admin:** demoting, deactivating or deleting the last active admin raises `23514` (hint `last_active_admin`). This holds for everyone, **including `service_role` and the SQL editor**. It also blocks deleting the auth user of the last admin (FK cascade). Concurrent changes are serialized with an advisory lock.
- **Self rule:** an admin cannot demote or deactivate themselves (`auth.uid() = user_id`, hint `own_role_change`). `service_role` and plain SQL sessions (`auth.uid()` null) are exempt. The panel runs role/active changes with the signed-in admin's own session so this rule applies; the invite and the insert of a new staff row use the service role.
- `staff.user_id` cannot be changed.
Tests: `supabase/tests/staff-guard.test.ts`.

### First admin (one time)
There is no admin until someone creates one. After the owner has signed up on the site and confirmed the e-mail, open the Supabase SQL editor, paste `supabase/bootstrap/make_admin.sql`, replace the two `EDIT ME` values (e-mail and full name) and run it. It is idempotent and raises an exception if no auth user has that e-mail. It is not a migration; never apply it automatically.

### Inviting staff (panel: /panel/ekip)
The panel calls `auth.admin.inviteUserByEmail` with `redirectTo = <NEXT_PUBLIC_SITE_URL>/auth/confirm?next=/panel/sifre-belirle`. In the Supabase dashboard:
1. Authentication > URL Configuration > Redirect URLs: allow `<site>/auth/confirm` (with the query).
2. Authentication > Email Templates > "Invite user": the link must go to our token-hash route, e.g.
   `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=invite">Daveti kabul et</a>`
   (`.RedirectTo` already contains `?next=/panel/sifre-belirle`).
If the e-mail already has an auth account, no duplicate is created: the existing account gets a staff row and no e-mail is sent.

## Patient search and automatic advisor (tasks 3.3-3.5)
`20260101000800_patient_search.sql`: `public.search_contacts(p_query, p_status, p_limit, p_offset)` (`SECURITY INVOKER`, authenticated only; non-staff get zero rows even for their own contact). Matching uses `strpos`, never `LIKE`, so `%`, `_`, quotes and `;` are plain text: name/e-mail substring (case-insensitive) and, with >= 3 digits in the query, a digits-only substring match on `phone_e164`. `p_limit` is capped at 100. `public.staff_directory()` (`SECURITY DEFINER`, active staff only, authenticated) returns id/name/role/active of all staff, because `staff` itself is only readable by admins; the panel uses it for advisor names and the reassignment list.
`20260101000900_auto_assign_advisor.sql`: `public.pick_advisor()` (`service_role` only) takes an advisory xact lock, then picks the active employee with the fewest active periods as advisor (tie: oldest latest assignment, never assigned first, then user_id); active admins only when there is no active employee; null when nobody. `settle_payment_success` now sets `advisor_staff_id` on the NEW period: the advisor of the contact's latest earlier ACTIVE period is reused if still active staff, else `pick_advisor()`. Tests: `supabase/tests/auto-assign.test.ts`, `supabase/tests/patient-search.test.ts`.

## First-message timer, disputes and lawyers (tasks 3.9, 3.12, 3.14)
`20260101001000_first_message_queue.sql`: `public.first_message_queue()` (`SECURITY INVOKER`, explicit `is_staff()` check, `search_path = ''`, `authenticated` only) lists ACTIVE service periods with a `succeeded` payment and `first_message_sent_at is null`, oldest `paid_at` first, with contact, package, advisor name (via `staff_directory()`) and `hours_elapsed`. Rule: the patient must get the first message within 24 h of `payments.paid_at` (any day or time); the pure helper is `src/lib/sla/firstMessage.ts` (warning from 20 h, overdue from 24 h). The panel marks the message as sent with the user session (`... where first_message_sent_at is null`, so it is idempotent); task 3.10 will do it automatically. Tests: `supabase/tests/first-message-queue.test.ts`.

Disputes: `payments.disputed` is toggled by staff through the existing column grant and staff policy. `search_contacts` is NOT changed; the patient list reads the flag with a separate RLS query. `src/lib/payments/totals.ts` sums succeeded payments per currency and reports disputed ones separately (use it for any total).

**Lawyer cost currency:** `lawyer_assignments.cost_minor` has no currency column. By convention it is ALWAYS entered and stored in **TRY, in kurus** (the company pays lawyers in lira). The panel labels the field "Maliyet (TL)"; parsing/formatting lives in `src/lib/lawyers/validation.ts`. Never mix it with GBP/EUR payment totals.

## Extra package and contiguous extension (task 3.11)
Staff create an "Ek paket linki" on the patient card: it is just the checkout deep link `<NEXT_PUBLIC_SITE_URL>/checkout?package=<uuid>&currency=<code>` (`src/lib/packages/extraLink.ts`, no token, no DB write). The patient must sign in as themselves, so the payment belongs to their own contact.
`20260101001100_extend_period.sql` replaces `settle_payment_success` (same grants, return shape, advisor logic) and changes only:
- **Dates:** `starts_at = greatest(paid_at, max(ends_at) of the contact's ACTIVE periods)`, `ends_at = starts_at + duration_days`. An extra package bought before the current one ends starts when it ends (no days lost); otherwise it starts at `paid_at`. The thank-you page reads `ends_at` of the period of that payment, so it shows the extended date.
- **First message (decision):** the 24 h rule is once per patient. If the contact has ANY earlier period with `first_message_sent_at` not null, the new period copies the EARLIEST such value and so never enters `first_message_queue()`. A patient without an earlier message is queued as before; the timer always uses `payments.paid_at`, never `starts_at`.
Tests: `supabase/tests/extend-period.test.ts`.

## FX rates and admin numbers (tasks 4.7, 4.8)
`20260101001300_fx_rates.sql`: `public.fx_rates(rate_date, currency, try_per_unit numeric(18,6) > 0, source)` with primary key (rate_date, currency); TRY is never stored (rate 1; a check forbids it). RLS: only admins SELECT; admins may INSERT/UPDATE only rows with `source = 'manual'` (the panel's manual rate form); `service_role` (daily cron, source `tcmb`) writes; no DELETE for anyone but the SQL editor. Also adds `payments.settled_try_minor bigint` (nullable), reserved for the real settlement amount from iyzico; nothing writes it yet. Tests: `supabase/tests/fx-rates.test.ts`.
`20260101001400_admin_numbers.sql`: `public.admin_month_numbers(p_from, p_to)` returns jsonb (`SECURITY INVOKER`, explicit `is_admin()` check returning NULL for everyone else, `search_path = ''`, `authenticated` only, `p_to` exclusive). Per-payment TL estimate = latest `fx_rates` row on or before the payment's Istanbul day (lateral lookup); a payment without a rate gives NULL and makes the totals NULL ('kur eksik') instead of a wrong number; disputed payments are excluded from revenue and counted separately. Tests: `supabase/tests/admin-numbers.test.ts`.

## Retention and anonymization (task 4.10)
`20260101001500_retention.sql` adds `contacts.last_message_at` (null until the WhatsApp inbound task 3.6 fills it; the rule then falls back to `created_at`) and `contacts.anonymized_at`, and makes `consent_records.user_id` nullable with `on delete set null` (it used to cascade, which would have destroyed the consent proof when the auth user is deleted).
- `anonymize_contact(contact_id)` (`SECURITY DEFINER`, `search_path = ''`, `service_role` only, idempotent): clears name, e-mail, phone, country, phone verification, consents and the auth link; status becomes `completed`; deletes the contact's `lawyer_assignments` and the former user's `phone_verifications`; KEEPS `payments`, `service_periods` and `consent_records` (`contact_id` stays, `user_id` becomes null). The phone number is freed (`phone_e164` is unique but null here). Staff are refused (`is_staff`). Returns `{status, former_user_id}`; the former auth user id is queued in `auth_deletions_pending` until the app has deleted the auth user and called `confirm_auth_deletions(ids)`.
  **Side effect:** the lawyer cost is deleted with the assignment, so lawyer cost totals of PAST months in `/panel/rakamlar` drop by the anonymized patients' share. Nothing is copied beforehand (decision).
- `retention_plan()` (read only): `stale_leads` (lead, no auth user, no payments or periods, last message else creation older than 90 days), `ended_patients` (has periods, none `active`, LATEST period end older than 12 months, so a newer period protects the person; skipped while a payment is pending since < 2 days) and `stale_unpaid_accounts` (count only, never deleted: open decision).
- `run_retention(p_apply default false)`: dry run returns counts and ids and changes nothing. `true` hard-deletes stale leads, anonymizes ended patients and returns the auth user ids to delete. One run at a time (advisory lock).
- Expired periods: `20260101001600_complete_expired_periods.sql` adds `complete_expired_periods()` (`SECURITY DEFINER`, `search_path = ''`, `service_role` only, idempotent, one transaction): active periods with `ends_at < now()` become `completed`, then `patient` contacts that have at least one period and NO active period left become `completed` (leads, anonymized contacts and contacts with an active period, including a future-starting newer one, are untouched). Returns `{periods_completed, contacts_completed}`. The daily cron runs it BEFORE retention, so retention's "no active period" rule sees expired patients. The same migration re-creates `settle_payment_success` identical to 3.11 except that a returning patient flips `completed` -> `patient` (was only `lead` -> `patient`; only when the contact has an EARLIER period of its own, and never for anonymized contacts). Tests: `supabase/tests/complete-periods.test.ts`.
- Cron: the daily job calls it with `p_apply = (RETENTION_APPLY === 'true')`; the response carries counts only. Patient-requested deletion: `/account/delete`.
Tests: `supabase/tests/retention.test.ts`.

## Staff handbook (task B.2)
`20260101002000_handbook.sql` adds `public.handbook_articles` for the panel page `/panel/rehber`. Nothing is public:
`anon` has no privilege and a patient sees zero rows. Active employees read published articles only (a draft's
address is a 404 for them), active admins read drafts too and are the only ones who insert, update and delete.
Inactive staff see nothing. Search runs in the app over the rows RLS returns (`src/lib/handbook/search.ts`), so the
migration adds no function. Optional starter drafts: `supabase/seed/handbook_starter.sql` (unpublished, never
overwrites an existing article). Tests: `supabase/tests/handbook.test.ts`.

## Patient reviews
`20260101002100_reviews.sql` adds `public.reviews` (rating 1-5, text up to 600 characters, status
`pending | approved | rejected`). Flow: the patient writes from `/account` once a service period has ended, an admin
approves or rejects it at `/panel/yorumlar`, approved ones appear on the home page.
- **Writing:** patients insert with their own session, sending only `service_period_id`, `rating` and `body` (column
  grant). A `BEFORE INSERT` trigger sets `contact_id` from the period, forces `status = 'pending'` and computes
  `display_name` from `contacts.full_name` (`review_display_name`: "ayşe nur kaya" -> "Ayşe K."). The insert policy
  then checks that the period is the caller's own, the contact is not anonymized and the period has ended
  (`status = 'completed'` or `ends_at <= now()`). One review per period (`unique(service_period_id)`).
- **Reading:** a patient reads their own reviews; active admins read all. Employees see none. `anon` has no table
  privilege: the site reads `public_reviews(p_limit)` (`SECURITY DEFINER`, capped at 50), which returns only id,
  rating, text, short name and approval date. The full name and phone never leave the database.
- **Moderation:** admins may update only `status` (column grant + admin policy); a trigger records `reviewed_at`
  and `reviewed_by`. A published review can be taken down by rejecting it.
- **Deletion:** anonymizing a contact (account deletion, retention) deletes their reviews (trigger on
  `contacts.anonymized_at`); hard-deleted contacts cascade.
- The short name is a snapshot taken when the review is written; a later name change does not update it.
Tests: `supabase/tests/reviews.test.ts`.
