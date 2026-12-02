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
