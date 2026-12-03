import { safeNextPath } from "@/lib/auth/redirect";

// Staff two-factor (Supabase Auth MFA, TOTP). Pure helpers: unit tested, no I/O.

export type Aal = "aal1" | "aal2" | null;

export type MfaStep = "ok" | "enroll" | "challenge";

// Pages that must stay reachable with an aal1 session, otherwise nobody could enrol or answer the challenge
// (redirect loop). Logout is a Server Action on every page, so it is not a path.
export const MFA_EXEMPT_PATHS = ["/panel/guvenlik", "/panel/mfa-dogrula"] as const;

export function isMfaExemptPath(path: string | null | undefined): boolean {
  if (!path) return false;
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "");
  return MFA_EXEMPT_PATHS.some((p) => clean === p || clean.startsWith(`${p}/`));
}

export type MfaDecisionInput = {
  // Current assurance level of the session and the level it could reach (null = unknown / lookup failed).
  aal: Aal;
  nextAal: Aal;
  // Does the user have a VERIFIED factor? null = unknown (lookup failed).
  hasVerifiedFactor: boolean | null;
  // REQUIRE_STAFF_MFA === "true".
  enforced: boolean;
  path?: string | null;
};

// The one place that decides the second factor step. Rules:
//  - exempt page (guvenlik, mfa-dogrula)                       -> ok
//  - session already aal2                                      -> ok
//  - a verified factor exists (flag on OR off)                 -> challenge (once a factor exists it is always enforced)
//  - flag on and no verified factor                            -> enroll
//  - flag on and anything unknown (lookup failed)              -> challenge (fail closed; that page reports the problem)
//  - flag off, no factor, or unknown                           -> ok (behaviour unchanged)
export function decideMfaStep(input: MfaDecisionInput): MfaStep {
  if (isMfaExemptPath(input.path)) return "ok";
  if (input.aal === "aal2") return "ok";
  if (input.hasVerifiedFactor === true || input.nextAal === "aal2") return "challenge";
  if (!input.enforced) return "ok";
  if (input.hasVerifiedFactor === false && input.aal === "aal1") return "enroll";
  return "challenge";
}

export const OTP_LENGTH = 6;

// Authenticator apps show "123 456"; accept spaces. Returns the 6 digits or null.
export function normalizeTotpCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

export const INVALID_CODE_MESSAGE = "Doğrulama kodu 6 haneli bir sayı olmalıdır.";

// Maps a Supabase MFA error to a friendly Turkish message. Never includes the code or any secret.
export function mfaErrorMessage(error: { code?: string; status?: number } | null | undefined): string {
  const code = error?.code;
  if (code === "mfa_verification_failed" || code === "mfa_challenge_expired") {
    return "Kod doğru değil veya süresi doldu. Uygulamadaki güncel kodu girin.";
  }
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || error?.status === 429) {
    return "Çok fazla deneme yapıldı. Birkaç dakika bekleyip tekrar deneyin.";
  }
  if (code === "mfa_factor_not_found") {
    return "İki adımlı doğrulama kaydı bulunamadı. Sayfayı yenileyip tekrar deneyin.";
  }
  if (code === "insufficient_aal") {
    return "Bu işlem için önce güncel bir kodla doğrulama yapmalısınız.";
  }
  if (code === "mfa_totp_enroll_not_enabled" || code === "mfa_totp_verify_not_enabled") {
    return "İki adımlı doğrulama henüz Supabase panelinde açılmamış. Yöneticiye haber verin.";
  }
  return "İşlem tamamlanamadı. Biraz sonra tekrar deneyin.";
}

// Supabase returns the QR as an SVG data URI (sometimes the bare SVG markup). Always returns a data URI usable
// in <img src>, or null when the value is not an SVG (never a remote URL).
export function qrImageSrc(qr: string | null | undefined): string | null {
  if (typeof qr !== "string") return null;
  const value = qr.trim();
  if (value.startsWith("data:image/svg+xml")) return value;
  if (value.startsWith("<svg")) return `data:image/svg+xml;utf-8,${encodeURIComponent(value)}`;
  return null;
}

// Only panel pages are valid destinations after the challenge; anything else (absolute URLs, //host, backslashes,
// other sections of the site) becomes /panel.
export function panelNextPath(next: string | null | undefined): string {
  const safe = safeNextPath(next, "/panel");
  return safe === "/panel" || safe.startsWith("/panel/") || safe.startsWith("/panel?") ? safe : "/panel";
}
