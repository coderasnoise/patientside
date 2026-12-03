// Cookie consent: pure helpers (no DOM access), so they are easy to test. The browser glue lives in
// src/components/consent/. Nothing non-essential may run until the matching category is granted.

export const CONSENT_COOKIE = "ps_cookie_consent";
export const CONSENT_COOKIE_VERSION = 1;
// About six months, in seconds.
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 183;

export const CONSENT_CATEGORIES = ["necessary", "analytics", "marketing"] as const;
export type ConsentCategory = (typeof CONSENT_CATEGORIES)[number];

export type ConsentChoice = { analytics: boolean; marketing: boolean };
export type StoredConsent = { v: 1; analytics: boolean; marketing: boolean; ts: number };

export const ACCEPT_ALL: ConsentChoice = { analytics: true, marketing: true };
export const REJECT_NON_ESSENTIAL: ConsentChoice = { analytics: false, marketing: false };

export function serializeConsent(choice: ConsentChoice, now: number = Date.now()): string {
  const stored: StoredConsent = {
    v: CONSENT_COOKIE_VERSION,
    analytics: choice.analytics === true,
    marketing: choice.marketing === true,
    ts: now,
  };
  return encodeURIComponent(JSON.stringify(stored));
}

// Defensive: anything unexpected (bad encoding, bad JSON, wrong version, wrong types, a timestamp in the
// future or older than the max age) means "no valid choice", so the banner asks again and nothing
// non-essential is enabled.
export function parseConsent(raw: string | null | undefined, now: number = Date.now()): StoredConsent | null {
  if (typeof raw !== "string" || raw === "" || raw.length > 512) return null;
  let data: unknown;
  try {
    data = JSON.parse(decodeURIComponent(raw));
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  if (d.v !== CONSENT_COOKIE_VERSION) return null;
  if (typeof d.analytics !== "boolean" || typeof d.marketing !== "boolean") return null;
  if (typeof d.ts !== "number" || !Number.isFinite(d.ts)) return null;
  if (d.ts > now + 5 * 60_000) return null;
  if (now - d.ts > CONSENT_MAX_AGE_SECONDS * 1000) return null;
  return { v: 1, analytics: d.analytics, marketing: d.marketing, ts: d.ts };
}

// Finds our cookie in a Cookie header / document.cookie string.
export function readConsentValue(cookieHeader: string | null | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === CONSENT_COOKIE) return part.slice(eq + 1).trim();
  }
  return null;
}

// The full Set-Cookie style string for document.cookie. Not HttpOnly: the banner and the consent gate
// must read it in the browser.
export function buildConsentCookie(
  choice: ConsentChoice,
  options: { secure: boolean; now?: number },
): string {
  const parts = [
    `${CONSENT_COOKIE}=${serializeConsent(choice, options.now)}`,
    "Path=/",
    `Max-Age=${CONSENT_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
  ];
  if (options.secure) parts.push("Secure");
  return parts.join("; ");
}

// "necessary" is always granted; the others only with an explicit, valid, current choice.
export function isCategoryGranted(consent: StoredConsent | null, category: ConsentCategory): boolean {
  if (category === "necessary") return true;
  if (!consent) return false;
  return consent[category] === true;
}
