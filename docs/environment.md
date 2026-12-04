# Environment variables

| Variable | Exposure | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | anon / publishable key (RLS applies) |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | admin key, bypasses RLS |
| `OTP_HMAC_SECRET` | server only | HMAC key for WhatsApp verification codes (`openssl rand -hex 32`) |
| `IYZICO_API_KEY` | server only | iyzico merchant API key (sandbox keys start with `sandbox-`) |
| `IYZICO_SECRET_KEY` | server only | iyzico merchant secret key, used to sign requests |
| `IYZICO_BASE_URL` | server only | iyzico API base URL; empty = sandbox `https://sandbox-api.iyzipay.com` |
| `NEXT_PUBLIC_SITE_URL` | browser + server | fixed public origin (no trailing slash); builds the iyzico `callbackUrl`, must be https and publicly reachable |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | browser + server | business WhatsApp number for the thank-you page button: digits only, E.164 without `+` (e.g. `447700900123`). Optional: if missing or invalid the page shows "We will contact you on WhatsApp shortly" instead of a button (never a broken link). The business number does not exist yet |
| `NEXT_PUBLIC_COMPANY_NAME` | browser + server | optional legal company name for the public footer; hidden when empty. Read in `src/lib/site/config.ts` (the only place that also holds the working brand name) |
| `NEXT_PUBLIC_COMPANY_ADDRESS` | browser + server | optional company address for the footer; hidden when empty |
| `NEXT_PUBLIC_COMPANY_REG_NO` | browser + server | optional company registration number for the footer; hidden when empty |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | browser + server | optional support e-mail for the footer (plain address, shown as a `mailto:` link); hidden when empty or not a plain address |
| `CRON_SECRET` | server only | protects `/api/cron/*` (`openssl rand -hex 32`). When set on the Vercel project, Vercel sends `Authorization: Bearer <CRON_SECRET>` with every cron request automatically. Unset = the cron route answers 503 |
| `RETENTION_APPLY` | server only | `true` (exactly) makes the daily retention job DELETE personal data (stale leads, ended patients) and the auth users of anonymized contacts. Anything else or unset = DRY RUN (only counts, nothing changes). **Keep it off** until the business has confirmed the retention rules with its legal adviser (see `docs/after-company-setup.md`) |
| `REQUIRE_STAFF_MFA` | server only | `true` (exactly, lowercase) makes the panel require a second factor (TOTP, aal2) for every staff member; staff without one are sent to `/panel/guvenlik` to enrol. Anything else or unset = off (members who already enrolled are still asked for a code). **Set it only after everyone enrolled** (rollout in `docs/auth.md`) |
| `ANTHROPIC_API_KEY` | server only | Claude API key for the lawyer summary draft (`/panel/hastalar/<id>/avukat-ozeti`, task 3.13). Optional: when empty the page says the AI draft is not set up and the rest of the panel works. Never give it a `NEXT_PUBLIC_` prefix. Read only in `src/lib/lawyer-summary/generate.ts` (imports `server-only`). The model is fixed in code (`SUMMARY_MODEL`) |
| `WHATSAPP_PROVIDER` | server only | `console` (default, development only) or a real provider once added |

## Where the values come from

Supabase dashboard > Project Settings > API: copy the Project URL, the
anon (publishable) key, and the service role key.

## Local setup

Copy `.env.example` to `.env.local` and fill in the values. `.env.local` is
git-ignored. Restart `pnpm dev` after changing it.

## Vercel

Project Settings > Environment Variables: add these variables for both
Production and Preview (`WHATSAPP_PROVIDER` is optional until a real provider exists; in production the console sender refuses to send). Do NOT mark `SUPABASE_SERVICE_ROLE_KEY` as exposed to
the client and never give it, or `OTP_HMAC_SECRET`, a `NEXT_PUBLIC_` prefix. It is read only in
`src/lib/supabase/admin.ts`, which imports `server-only`.

## Rules

Secrets never go into code, tests, docs, or commits. Only `.env.example`
(with empty values) is committed.
