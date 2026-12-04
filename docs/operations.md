# Operations guide (single maintainer)

Practical checklists for running Patientside. Start with section 9 (what each part does) and section 10 (what to do when
something breaks); sections 1-8 are the detailed checklists they point to. Nothing here is asserted about your Supabase/Vercel **plan**: wherever a feature
depends on the plan, the text says CHECK and tells you where to look. Dashboards change; if a menu name differs, search for the feature.

## 1. Security headers and the CSP

`next.config.ts` sets these on every route (code: `src/lib/security/headers.ts`, unit tested):

| Header | Value |
| --- | --- |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Frame-Options` | `DENY` (the page can never be framed) |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` (browsers ignore it over plain http, so localhost is unaffected) |
| `Content-Security-Policy-Report-Only` | `default-src 'self'`; `script-src 'self' 'unsafe-inline'`; `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:` + Supabase origin; `connect-src 'self'` + Supabase origin; `font-src 'self'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'` |

- The Supabase origin comes from `NEXT_PUBLIC_SUPABASE_URL` when the app is **built** (it is invalid or missing -> left out, nothing breaks).
- `'unsafe-inline'` is what Next.js needs without a per-request nonce (Next docs, "Content Security Policy > Without Nonces"). `'unsafe-eval'` is added only in `next dev`.
- `data:` in `img-src` is for the two-factor QR code (an SVG data URI from Supabase).
- **COOP / COEP / CORP are deliberately NOT set.** iyzico sends the buyer back with a cross-site top-level POST to
  `/api/payments/iyzico/callback`, and the buyer is sent to iyzico by a top-level redirect. None of the headers above affect incoming cross-site
  POSTs or outgoing top-level navigation. We never frame iyzico (no `checkoutFormContent`), so `X-Frame-Options: DENY` is safe too.

### Verify after a build

    pnpm build && pnpm start        # in one terminal
    scripts/check-security-headers.sh http://localhost:3000     # in another; prints OK or what is missing
    curl -sI http://localhost:3000/login                         # or look by hand

### Reviewing CSP reports and switching to enforcing later

The CSP is **report-only**: browsers never block anything because of it, they only log violations.

1. Open the production site in Chrome with DevTools > Console open. Violations read `[Report Only] Refused to load ... because it violates the following Content Security Policy directive ...`.
2. Walk through: home, login, signup, packages, checkout, `/checkout/pay` (the redirect to iyzico), the thank-you page, `/panel/*` (every menu item, `/panel/guvenlik` with the QR code), a CSV export.
3. Things to expect and decide on: **`form-action 'self'`** can report when a form post ends in a redirect to iyzico (Chrome applies `form-action` to redirects). Our payment start is a Server Action and the browser is moved by script, so it normally does not, but check. If it reports, add the iyzico origin to `form-action` (or drop `form-action`) before enforcing. Other expected additions: nothing, unless a new third-party script/image is added (for example a WhatsApp widget or analytics).
4. There is no report endpoint (no `report-uri`/`report-to`): the console is the report channel. If you want collected reports later, add a `report-to` endpoint (a small route handler that logs the JSON to Vercel logs) and watch it for a week.
5. Switch to enforcing: in `src/lib/security/headers.ts` change the key `Content-Security-Policy-Report-Only` to `Content-Security-Policy` (update `headers.test.ts`, which currently asserts it is report-only), deploy to a **preview**, repeat step 2 with the console open, then promote. Keep a rollback ready: revert that one line.
6. Optional hardening later: replace `'unsafe-inline'` with per-request nonces through `src/proxy.ts` (Next docs, "Nonces"). That forces dynamic rendering for all pages, so measure first.

## 2. Backups and the restore drill

### What to CHECK in the Supabase dashboard (do not assume)

Project > Database > Backups (and Organization > Billing for the plan):

- [ ] Plan name: _______ . Which backup features does **this plan** list on the Backups page?
- [ ] **Daily backups**: are they listed, and what is the latest backup timestamp?
- [ ] **Retention days**: how many days of daily backups are kept for this plan? (write the number here: ___ )
- [ ] **Point in time recovery (PITR)**: is it available, is it enabled, is it a paid add-on on this plan? Recovery window: ___
- [ ] Can you **download** a backup, or only restore in place? (Free plans are commonly limited here; CHECK.)
- [ ] Who gets the backup failure/usage emails (Organization > Team and project notification settings)?

Write the answers in the table at the end of this section so the next drill can compare. If the plan has no usable backups, take your own:
`pg_dump` the `public` schema from a machine with the `psql` tools, using the **direct connection string** from the dashboard, at least before every schema migration:

    pg_dump "$DIRECT_DATABASE_URL" --schema=public --no-owner -Fc -f patientside-$(date +%F).dump

Store the dump encrypted and outside the repo (it contains personal data). Never commit it. Auth users (`auth.users`) are NOT in a `public` dump; a plan backup includes them, a `public` dump does not.

### Restore rehearsal (do once before launch, then every quarter)

Restore into a **scratch** Supabase project, never into production.

1. Create a scratch project (free tier is fine for a rehearsal; CHECK the free-project limit in your organization).
2. Restore: use the dashboard's restore/clone option if this plan offers one (CHECK), else `pg_restore` of your own dump into the scratch database:
   `pg_restore --no-owner --clean --if-exists -d "$SCRATCH_DATABASE_URL" patientside-YYYY-MM-DD.dump`.
3. Compare row counts against production (run in the SQL editor of both projects; production counts are read-only `select`s):

       select 'contacts' t, count(*) from public.contacts
       union all select 'staff', count(*) from public.staff
       union all select 'packages', count(*) from public.packages
       union all select 'package_prices', count(*) from public.package_prices
       union all select 'payments', count(*) from public.payments
       union all select 'service_periods', count(*) from public.service_periods
       union all select 'fx_rates', count(*) from public.fx_rates
       union all select 'site_pages', count(*) from public.site_pages
       union all select 'lawyer_assignments', count(*) from public.lawyer_assignments
       union all select 'consent_records', count(*) from public.consent_records
       union all select 'phone_verifications', count(*) from public.phone_verifications
       union all select 'auth_deletions_pending', count(*) from public.auth_deletions_pending
       union all select 'auth.users', count(*) from auth.users;

   Expected: each table matches production **as of the backup time** (counts can be lower by what happened after the backup; they must never be higher). `auth.users` must be present only if the backup includes the auth schema.
4. Spot checks in the scratch project: the latest 3 `payments` rows have the right `status` and `amount_minor`; `select count(*) from public.staff where role = 'admin' and active` is at least 1; RLS is still on (`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'` shows `t` everywhere).
5. Point a **local** `.env.local` (never Vercel production) at the scratch project and run `pnpm dev`: log in as staff, open a patient, open `/panel/rakamlar`.
6. Record: date, backup used, time the restore took, counts, problems. Then **delete the scratch project** (it holds personal data).

| Date | Plan | Backup used | Restore took | Row counts matched | Notes |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |

Also keep the migrations (`supabase/migrations/`) in git: the schema can always be rebuilt, but the data only from a backup.

## 3. Secrets rotation

Rotate on a schedule (for example every 6-12 months) and **immediately** when a key may have leaked (section 4). General order: create the new
value, put it on Vercel (Production and Preview), redeploy, verify, **then** revoke the old one. Env changes on Vercel need a redeploy to take effect.

| Secret | Where it comes from / lives | Rotation steps | Effect |
| --- | --- | --- | --- |
| iyzico `IYZICO_API_KEY` + `IYZICO_SECRET_KEY` | iyzico merchant panel > Settings > Merchant Settings (separate for sandbox and live) | generate new pair in the iyzico panel; set both on Vercel; redeploy; make a sandbox/live test payment; revoke the old pair | payments in flight during the switch may fail; do it at a quiet hour. The webhook signature also uses the secret key |
| Supabase service role key | Dashboard > Project Settings > API (JWT keys / API keys; the menu differs by project version, CHECK) | create/rotate the key in the dashboard; set `SUPABASE_SERVICE_ROLE_KEY` on Vercel; redeploy | rotating the legacy JWT secret also invalidates the anon key and **all user sessions**: re-set `NEXT_PUBLIC_SUPABASE_ANON_KEY` too and expect everyone to log in again. Prefer the newer rotatable key types where your project has them (CHECK) |
| Supabase anon/publishable key | same page | only if it changed above | public by design (RLS protects data) but must match the project |
| `OTP_HMAC_SECRET` | `openssl rand -hex 32` | set the new value on Vercel; redeploy | **only pending WhatsApp codes become invalid** (people just request a new one); verified phones are unaffected |
| `CRON_SECRET` | `openssl rand -hex 32` | set on Vercel; redeploy (Vercel then sends the new value to `/api/cron/*` itself) | none if the redeploy finishes; a manual curl with the old value gets 401 |
| WhatsApp provider credentials | provider dashboard (not chosen yet; see `docs/after-company-setup.md`) | create new token; set on Vercel; redeploy; send a test code; revoke old | codes fail to send while the old token is revoked and the new one is not live |
| Vercel automation bypass secret (`VERCEL_AUTOMATION_BYPASS_SECRET`, preview only) | Vercel project > Deployment Protection | regenerate; update the preview env var | only affects preview callbacks |
| Staff passwords | each person | ask them to change it; or remove their account (section 5) | |

After every rotation: log in, start a sandbox checkout, check Vercel logs for `[iyzico callback]` errors.

## 4. If a key leaks

1. **Revoke first, investigate second.** Rotate the leaked secret now (section 3), redeploy, revoke the old one.
2. Service role key leaked (it bypasses RLS: full read/write of all data): rotate; then review Supabase logs (Logs > API / Postgres) for the exposure window; check `staff` for unknown admins (`select * from public.staff order by created_at desc`) and `auth.users` for unknown users; consider every user session compromised if the JWT secret was rotated.
3. iyzico keys leaked: rotate in the iyzico panel; review recent payments for ones you did not start; tell iyzico support if anything looks wrong.
4. If it was committed to git: removing the file is not enough. Rotate, then (optionally) rewrite history; assume the old value is public forever.
5. Personal data may have been exposed? Under KVKK/GDPR there can be a notification duty with short deadlines (KVKK: 72 hours). Contact your legal adviser right away (see `docs/after-company-setup.md`). Write down what happened and when.
6. Afterwards: find how it leaked and fix that (a pasted log, a screenshot, a `NEXT_PUBLIC_` prefix by mistake).

## 5. Staff offboarding

Do all of these the same day the person leaves:

1. `/panel/ekip`: set the person to **Pasif** (they lose all panel access immediately; RLS also treats inactive staff as no staff). Do not delete their row if payments or assignments reference them.
2. Supabase dashboard > Authentication > Users: delete the user, or at least sign them out/ban them (CHECK the available options). Removing the user also removes their MFA factors.
3. Remove them from the Supabase organization/project (Organization > Team) and from the Vercel team (Settings > Members), GitHub, the iyzico panel, the WhatsApp provider dashboard, and the shared mailbox/password manager.
4. If they ever saw a secret (service role key, iyzico keys, `CRON_SECRET`, `OTP_HMAC_SECRET`): rotate it (section 3).
5. Check `/panel/ekip` shows them as Pasif and that no active admin was lost (at least two admins is safer).

## 6. Passwords and Auth settings

- The app enforces **at least 10 characters, one letter and one digit** for staff passwords (`src/lib/staff/validation.ts`). Customers sign up through `/signup` with its own validation (`src/lib/auth/validation.ts`).
- Supabase enforces its own rules independently: set **Authentication > Sign In / Providers > Email > Minimum password length** (menu name may vary) to **10** and the required characters to match (letters and digits). Otherwise the dashboard default (6) applies to flows that bypass the app.
- **Leaked password protection** (checks passwords against HaveIBeenPwned; the Supabase security advisor flags it when it is off): enable it under the same Authentication settings. **This is plan-dependent: CHECK** whether your plan offers it. If not, note it in `docs/after-company-setup.md`.
- Run the Supabase **advisors** (Database > Advisors: Security and Performance) before launch and after schema changes.
- Two-factor for staff: `docs/auth.md` ("Staff two-factor authentication"). Turn on `REQUIRE_STAFF_MFA=true` after everyone enrolled.

## 7. Monitoring

Vercel project > Logs (or Observability; CHECK what your plan keeps and for how long, Hobby plans keep very little):

- Search `[iyzico callback]` and `[iyzico webhook]`: every line there is an error or mismatch (`amount_mismatch`, `error missing env`). There should be none on a normal day. A `payment=<id>` lets you look the payment up.
- Search `cron`: lines such as `cron abandon-payments`, `cron fx-rates`, `cron retention` are failures. The daily job (`/api/cron/daily`, 03:00 UTC) answers HTTP 500 when any sub job failed, so it shows as failed in Vercel > Settings > Cron Jobs. Check that page after the first deployments and once a week; the retention counts appear in its response (dry run until `RETENTION_APPLY=true`).
- Search `payments-export:` for failed CSV exports.
- Filter by status code 5xx and by `/api/payments/iyzico/*`.
- Vercel can email you about failed deployments (Settings > Notifications); consider a log drain or an uptime monitor on the home page (`/api/health` is development-only and answers 404 in production; free uptime services exist).
- Weekly 5-minute routine: Vercel cron status, `[iyzico` errors, Supabase advisors, `/panel/ekip` (unexpected members, anyone without two-factor), Supabase usage/limits.

## 8. Dashboard settings to double check before launch

Supabase:

- [ ] Authentication > Providers > Email: enabled, **Confirm email ON**.
- [ ] Authentication > URL Configuration: Site URL is the production URL; redirect URLs list only the production URL, localhost and the preview pattern (`docs/auth.md`).
- [ ] Authentication > SMTP: custom SMTP configured (default sender is heavily rate limited).
- [ ] Authentication > Multi-Factor: TOTP enabled.
- [ ] Minimum password length 10; leaked password protection if the plan offers it.
- [ ] Authentication > Rate Limits reviewed (sign-in, OTP, MFA verification).
- [ ] Sign-ups: decide whether public sign-up should stay on (customers need it).
- [ ] Row Level Security is ON for every table in `public` (Database > Tables shows it; advisors confirm).
- [ ] Advisors (Security) show no unresolved errors.
- [ ] Backups: the section 2 checklist is filled in and one restore rehearsal was done.
- [ ] Project settings: the service role key is stored only in Vercel; **no** other copy (chat, screenshots).
- [ ] Network restrictions / SSL enforcement: CHECK whether available on your plan and whether you want them.

Vercel:

- [ ] Environment variables set for Production (list in `docs/environment.md`); `SUPABASE_SERVICE_ROLE_KEY`, `OTP_HMAC_SECRET`, `CRON_SECRET`, iyzico keys are **not** exposed to the client and have no `NEXT_PUBLIC_` prefix.
- [ ] `NEXT_PUBLIC_SITE_URL` is the exact production origin (https, no trailing slash); `IYZICO_BASE_URL` is the live URL only when going live.
- [ ] `WHATSAPP_PROVIDER` is a real provider (the console sender refuses to run in production).
- [ ] `RETENTION_APPLY` unset until the legal review is done (`docs/after-company-setup.md`).
- [ ] Deployment Protection: production public; previews protected.
- [ ] Cron job `/api/cron/daily` is listed and its last run succeeded (plan limits on cron: CHECK).
- [ ] Domain with HTTPS; the HSTS header is only sent over https, so test after the domain works.
- [ ] Team members: only people who need access.

iyzico: see `docs/payments.md` and `docs/after-company-setup.md` (webhook URL, signature format, currencies; postponed until the company exists).

## 9. System map: what each part does

One Next.js app on Vercel, one Supabase project (Postgres + Auth, eu-central-1), iyzico for cards, a daily Vercel cron.
Each row says where the code is and which outside service it depends on.

| Part | What it does | Code | Depends on |
| --- | --- | --- | --- |
| Public site | Home, packages, FAQ, admin-written pages under `/p/<slug>` | `src/app/(site)/`, `src/lib/site/`, `src/lib/content/public.ts` | Supabase (packages, prices, `site_pages`) |
| Sign-up, login, sessions | E-mail + password accounts; the proxy refreshes the session cookie and sends logged-out visitors on `/account` and `/panel` to `/login` | `src/app/auth/`, `src/app/login/`, `src/app/signup/`, `src/proxy.ts`, `docs/auth.md` | Supabase Auth, Supabase SMTP for confirmation mails |
| Phone verification | 6-digit WhatsApp code, rate limits and lockout in the database | `src/app/account/phone/`, `src/lib/phone/`, `src/lib/whatsapp/sender.ts` | WhatsApp provider (`WHATSAPP_PROVIDER`; the console sender refuses to run in production) |
| Checkout and payment | Consent boxes, payment start, iyzico callback and webhook, one settlement path that opens the service period | `src/app/checkout/`, `src/app/api/payments/iyzico/`, `src/lib/payments/`, `docs/payments.md` | iyzico, `NEXT_PUBLIC_SITE_URL` (callback URL) |
| Patient account | The patient's package, end date, payments, delete account | `src/app/account/`, `src/lib/account/` | Supabase |
| Staff panel | Patients list and card, first-message queue (24 h), lawyers, disputes, extra package links, team, content, numbers, FX rates, CSV export, two-factor | `src/app/panel/`, `src/lib/patients/`, `src/lib/staff/`, `src/lib/numbers/` | Supabase (RLS decides what each role sees) |
| Handbook (Rehber) | Knowledge base for staff at `/panel/rehber`: admins write, every active staff member reads and searches published articles | `src/app/panel/(shell)/rehber/`, `src/lib/handbook/`, table `handbook_articles` | Supabase |
| Daily cron | 03:00 UTC: abandon stale payments, fetch TCMB FX rates, complete expired periods, retention (dry run unless `RETENTION_APPLY=true`) | `vercel.json`, `src/app/api/cron/daily/route.ts`, `src/lib/cron/jobs.ts` | `CRON_SECRET`, TCMB `today.xml`, Supabase service role key |
| Database rules | Tables, RLS policies, the functions that settle payments, assign advisors, guard the last admin | `supabase/migrations/`, tests in `supabase/tests/`, notes in `supabase/README.md` | |
| Security headers | CSP (report-only), HSTS, frame and referrer rules on every route | `src/lib/security/headers.ts`, section 1 | |

Not built yet (so not something that can break): the incoming WhatsApp message webhook and number matching (3.6-3.8),
sending the first-message template from the panel (3.10), the payment summary e-mail (2.12), the Meta purchase event (4.9).

## 10. When something breaks: where to look

Always first: Vercel > the project > Deployments (did the last deploy fail or change something?) and Logs filtered on the
route in question (section 7). Then:

| Symptom | Look at | Usual cause and fix |
| --- | --- | --- |
| Whole site is down or 500 everywhere | Vercel Deployments, Logs; Supabase status page and project health | Bad deploy: **Promote** the previous deployment (section 11). Missing env var after a change: set it, redeploy. Supabase paused or over a limit: dashboard > project |
| Nobody can log in, or `/panel` keeps sending people to `/login` | Supabase > Authentication > Logs; `NEXT_PUBLIC_SUPABASE_URL` and anon key on Vercel | Rotated keys not redeployed (section 3), wrong Site URL / redirect URLs (section 8, `docs/auth.md`) |
| New sign-ups never get the confirmation mail | Supabase > Authentication > Logs, SMTP settings | Default Supabase sender rate limit; configure custom SMTP (section 8) |
| A staff member gets "page not found" in the panel | `/panel/ekip`: is the member active, admin or employee? | Employees get 404 on admin pages by design. Inactive members get 404 everywhere |
| Staff are sent to the code screen in a loop | `docs/auth.md` "Staff two-factor authentication" | `REQUIRE_STAFF_MFA=true` before everyone enrolled; the member re-enrols in `/panel/guvenlik` |
| Phone code never arrives | Logs around `/account/phone`; `WHATSAPP_PROVIDER` | Provider not configured or its token revoked (section 3); WhatsApp template not approved |
| Card payment fails or the patient lands on an error page | Logs: `[iyzico callback]`, `[iyzico webhook]`; the `payments` row (`status`, `failure_reason`) | `amount_mismatch`: compare the iyzico panel with `amount_minor`. `not configured`: iyzico env vars. Sandbox vs live URL in `IYZICO_BASE_URL`. Details: `docs/payments.md` |
| Patient paid but has no package / no card in the panel | `payments` row status; iyzico panel for the same payment | Settlement did not run. A later callback or webhook for the same payment still settles it (even a `failed` or `abandoned` one); `docs/payments.md` explains the single settlement path. Never insert a service period by hand without reading it |
| Payment stays `pending` | Daily cron result (Vercel > Settings > Cron Jobs) | The daily abandon job moves `pending` payments older than 2 hours to `abandoned` (`docs/payments.md`); check the cron ran |
| Cron shows as failed | Vercel > Cron Jobs > last run; Logs `cron ` | The JSON response names the failing job. `tcmb unreachable`: TCMB had an outage, the next run fills it; the panel keeps the last rate. `rpc failed`: a migration missing on the hosted project |
| Numbers (`/panel/rakamlar`) look wrong | FX rates page `/panel/rakamlar/kurlar` | Missing rate for a day; enter it by hand there |
| Public page edits do not show | `/panel/icerik/sayfalar`: is it published? | Saving refreshes the cached page; a page that is not published shows the not-found page (`docs/after-company-setup.md`) |
| Handbook article missing for employees | `/panel/rehber` as an admin | The article is a draft ("Taslak"): tick "Ekibe açık" and save |
| Browser console shows `[Report Only] ... Content Security Policy` | Section 1 | Report-only, nothing is blocked; add the origin only if the feature is wanted |

## 11. Deploying, rolling back and database migrations

- **Deploy:** merging to `main` deploys production on Vercel; every pull request gets a preview. Before merging:
  `pnpm lint && pnpm typecheck && pnpm test && pnpm build` (and `pnpm test:db` with a local Postgres for database changes, `supabase/README.md`).
- **Roll back the app:** Vercel > Deployments > the last good production deployment > **Promote** (or Instant Rollback). This does not undo
  database migrations, so a rollback only works cleanly when the database change was additive.
- **Migrations:** files in `supabase/migrations/` are applied to the hosted project by hand, in filename order, never edited after they were applied.
  Order: take a backup or `pg_dump` (section 2), apply the migration (SQL editor or the Supabase CLI), run the Security advisor, **then** merge the code
  that needs it. Write migrations additively (new tables, new columns with defaults) so the old app keeps working until the deploy finishes.
- **Check what the hosted project has:** Supabase > Database > Migrations lists the applied ones when they were applied through the CLI or MCP;
  otherwise compare with `select tablename from pg_tables where schemaname = 'public'`.
- **Seeds** in `supabase/seed/` are never applied automatically. `sample_packages.sql` is for local development only;
  `draft_legal_pages.sql` and `handbook_starter.sql` add unpublished drafts and may be run on production when wanted.

## 12. Going live (task 4.13)

1. Sections 2, 6 and 8 done: the backup drill is recorded, dashboard settings are checked.
2. Domain: Vercel > Settings > Domains > add the domain (and `www` redirecting to it). Set the DNS records Vercel shows at the registrar,
   wait until Vercel reports the certificate as valid.
3. Set `NEXT_PUBLIC_SITE_URL` to `https://<domain>` (no trailing slash) for Production, redeploy. Update Supabase > Authentication > URL
   Configuration (Site URL and redirect URLs) to the same origin.
4. iyzico: live keys, `IYZICO_BASE_URL` to the live API, the webhook URL `https://<domain>/api/payments/iyzico/webhook` in the iyzico panel
   (`docs/after-company-setup.md`).
5. `WHATSAPP_PROVIDER` set to the real provider; send yourself a code.
6. `scripts/check-security-headers.sh https://<domain>` prints OK; HSTS is now sent.
7. End-to-end test (task 4.12): sign up, verify the phone, pay a small real amount, see the patient in the panel, reply on WhatsApp.
8. After a day: the cron ran (Vercel > Cron Jobs), no `[iyzico` errors in the logs, Supabase advisors clean.
