# Authentication (task 2.1)

Email + password with **mandatory email confirmation**. Supabase Auth via `@supabase/ssr` cookies.

## Flow

1. `/signup` -> Server Action `signUp` -> `supabase.auth.signUp` with `emailRedirectTo = <origin>/auth/confirm`.
   Always redirects to `/signup/check-email` (never reveals whether the address is already registered).
2. The user opens the email link -> `GET /auth/confirm?token_hash=...&type=email` -> `verifyOtp` sets the
   session cookies -> redirect to `/account`. On failure: `/login?error=confirm_failed`.
   An optional `next` param is accepted only if it is a same-origin relative path (`src/lib/auth/redirect.ts`).
3. `/login` -> `logIn` (`signInWithPassword`). Unconfirmed email shows a message with a "Resend confirmation email"
   button (`resendConfirmation`, `supabase.auth.resend`). Bad credentials show one generic message.
4. `/account` (placeholder) requires a session; `logOut` signs out and returns to `/login`.
5. `src/proxy.ts` (Next 16 `proxy`, formerly `middleware`) refreshes the session cookies on each request and
   redirects unauthenticated requests for `/account` to `/login`. If Supabase env vars are missing it fails closed
   (redirect to `/login` for protected paths). The page itself also re-checks with `getUser()`.

## Supabase dashboard settings (required)

- Authentication > Providers > **Email**: enabled; **Confirm email: ON**.
- Authentication > URL Configuration:
  - **Site URL**: the production URL.
  - **Redirect URLs**:
    - `http://localhost:3000/auth/confirm`
    - the Vercel preview URL pattern, e.g. `https://<project>-*-<team>.vercel.app/auth/confirm`
    - the production URL, e.g. `https://<production-domain>/auth/confirm`
- Authentication > Email Templates > **Confirm signup**: link must use the token hash:

  ```html
  <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Confirm your email</a>
  ```

  (`{{ .SiteURL }}` can be replaced by `{{ .RedirectTo }}`-based links if per-environment origins are needed;
  keep the path `/auth/confirm`, `token_hash` and `type=email`.)

## Before launch

Supabase's default email sender is heavily rate limited (a few emails per hour, project-wide) and not meant for
production. Configure a **custom SMTP provider** (Authentication > SMTP Settings) before launch.

## Before launch (task 4.13)

- Replace the `Origin` header in `getOrigin()` (`src/app/auth/actions.ts`) with a fixed site URL from an environment variable, so the confirmation link never depends on the request.
- Set up custom SMTP in Supabase (the default sender is heavily rate limited).

## Phone verification (tasks 2.3 / 2.4)

1. `/account/phone` -> `requestPhoneCodeAction` -> `start_phone_code` (rate limits enforced in Postgres) -> WhatsApp sender -> `/account/phone/verify`.
2. `/account/phone/verify` shows the masked number (last 3 digits), a 6-digit input, Verify, Resend code (same 60 s / 5 per hour limits) and "Use a different number".
3. `verifyPhoneCodeAction` takes the user id from the session and the phone from the user's latest pending `phone_verifications` row (never from the form), then calls `verify_phone_code`. On success it redirects to `/account?phone=verified` ("Phone verified").
4. Both SQL functions are service-role only; the browser and `anon`/`authenticated` can never call them. Only the HMAC of the code is stored (`OTP_HMAC_SECRET`).

## Staff two-factor authentication (task 4.11)

The panel shows conversations that can contain health information, so staff can protect their login with a TOTP
app (Google Authenticator, Microsoft Authenticator, 1Password ...). It uses Supabase Auth MFA (`supabase.auth.mfa.*`).

### Supabase dashboard (required once)

- Authentication > Multi-Factor (or Sign In / Providers > MFA, the menu name varies by dashboard version): **TOTP enabled**
  (enrol and verify). Without it the Güvenlik page shows "henüz Supabase panelinde açılmamış".
- Phone/WebAuthn factors are not used.

### Pages

- `/panel/guvenlik` ("Güvenlik" in the menu, every staff member): shows Açık/Kapalı. Enrol: "Kurulumu başlat" calls
  `mfa.enroll({ factorType: "totp" })`, shows the QR (SVG data URI in an `<img>` with alt text) and the secret for manual
  entry, then a 6-digit code is verified with `mfa.challengeAndVerify`. Disable: re-enter a current code, then
  `mfa.unenroll` (disabled while `REQUIRE_STAFF_MFA=true`). Abandoned (unverified) factors are removed when a new enrolment starts.
- `/panel/mfa-dogrula`: the code challenge for a session at aal1. After success it returns to the page the person wanted (`next`,
  accepted only when it is a `/panel` path, see `panelNextPath`) or `/panel`. It also has "Çıkış yap".
- `/panel/ekip` (admins) shows "İki adımlı doğrulama: Açık/Kapalı/Bilinmiyor" per member, read with the service role
  (`supabase.auth.admin.mfa.listFactors`, marked experimental in supabase-js). "Bilinmiyor" = the lookup failed.

### Decision rules (`decideMfaStep` in `src/lib/staff/mfa.ts`, pure and tested)

`requireStaff()`, `requireAdmin()` and the payments export route (`getAdminAccess()` -> 403 `mfa_required`) call it:

| situation | result |
| --- | --- |
| `/panel/guvenlik` or `/panel/mfa-dogrula` | ok (must stay reachable at aal1, so no redirect loops) |
| session already aal2 | ok |
| a verified factor exists (flag on **or off**) | challenge -> `/panel/mfa-dogrula?next=...` |
| flag on, no factor | enroll -> `/panel/guvenlik?bildirim=zorunlu` |
| flag on, lookup failed | challenge (fail closed; the page reports the problem) |
| flag off, no factor | ok (unchanged) |

**Decision:** once a member has enrolled a factor, the app always asks for the code, even while `REQUIRE_STAFF_MFA` is off.
Enrolling is the member's own choice; silently ignoring it would be a false sense of security.

Why the panel layout does not check it: `/panel/guvenlik` is inside the panel shell and must render at aal1, and a layout cannot
know the current path. The layout only renders the menu (no data); every page and Server Action calls `requireStaff()` or
`requireAdmin()`, which enforce it. `src/app/panel/mfa-guard.test.ts` fails if a panel page forgets to call one.

`src/proxy.ts` is unchanged: it only knows the JWT, not whether a factor exists, and finding out costs an extra Supabase call on
every request. The proxy still only redirects visitors without a session.

Brute force: Supabase rate-limits MFA verification itself; the app shows a friendly "Çok fazla deneme" message. Codes and secrets are never logged.

### Rollout plan

1. Enable TOTP in the Supabase dashboard (above) and deploy.
2. Every staff member (admins first) signs in, opens **Güvenlik** and enrols. `/panel/ekip` shows who has not yet.
3. When everyone shows "Açık", set `REQUIRE_STAFF_MFA=true` on Vercel (Production, and Preview if wanted) and redeploy.
4. Lost phone: the app has no self-service reset and no recovery codes (one TOTP factor per person). The maintainer removes the factor
   (`supabase.auth.admin.mfa.deleteFactor({ userId, id })` with the service role, or the factor controls on the user in the Supabase dashboard if
   your dashboard version has them: CHECK, the dashboard changes). The member can then enrol again. Practice this once before turning the flag on,
   and keep a second admin enrolled so one lost phone never locks everyone out.
