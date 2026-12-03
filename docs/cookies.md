# Cookies set by the site

Facts for writing the cookie policy. Update this list whenever a cookie or tracker is added.
No analytics or marketing scripts exist yet (Meta tracking is task 4.9).

| Cookie | Set by | Category | Purpose | Lifetime |
| --- | --- | --- | --- | --- |
| `sb-<project>-auth-token` (may be split into `...-auth-token.0`, `.1`) and, during sign-in, a PKCE code verifier cookie `sb-<project>-auth-token-code-verifier` | Supabase Auth via `@supabase/ssr` (`src/proxy.ts`, `src/lib/supabase/*`) | Strictly necessary | keeps a logged-in user (patient or staff) signed in and refreshes the session | session tokens refreshed by the proxy; Supabase defaults apply (verify the exact max-age in the live project) |
| `ps_cookie_consent` | the site itself (`src/lib/consent/cookies.ts`) | Strictly necessary (it stores the cookie choice) | remembers the visitor's choice: JSON `{v:1, analytics, marketing, ts}` | 6 months (`Max-Age` 183 days), `Path=/`, `SameSite=Lax`, `Secure` in production, not `HttpOnly` (the banner reads it in the browser) |

The cookie name `sb-<project>` uses the Supabase project reference. Visitors who never log in only get `ps_cookie_consent`, and only after they make a choice.

## Consent mechanism

- Banner: shown when no valid choice exists. "Accept all" and "Reject non-essential" are equally prominent; "Choose" opens toggles for analytics and marketing. The footer button "Cookie settings" reopens it.
- Ignoring the banner or rejecting leaves analytics and marketing OFF.
- A choice older than 6 months, or one that cannot be parsed, counts as "no choice".
- For task 4.9: wrap client code in `<ConsentGate category="marketing">...</ConsentGate>` (`src/components/consent/cookie-consent.tsx`) or check `hasConsent("marketing")` (`src/lib/consent/browser.ts`) before loading any script. Nothing loads until the category is granted. If the visitor later withdraws consent, already loaded scripts stay until the next page load, so reload when consent is withdrawn.
- The CSP (`src/lib/security/headers.ts`) must also allow the tracker's hosts before 4.9 ships.
