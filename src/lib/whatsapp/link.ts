// Pure helpers for the "Message us on WhatsApp" link (no env access, no I/O).

/** E.164 digits without '+': 8 to 15 digits, first digit not 0. */
const WA_NUMBER = /^[1-9][0-9]{7,14}$/;

/**
 * Returns the number when it is digits only (E.164 without '+'), otherwise null.
 * Whitespace around the value is ignored; '+', spaces, dashes and the like are rejected
 * instead of being "fixed", so a mistyped env var shows the fallback rather than a wrong link.
 */
export function normalizeWhatsAppNumber(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return WA_NUMBER.test(v) ? v : null;
}

/** https://wa.me/<number>?text=<encoded text>, or null when the number is missing/invalid. */
export function buildWhatsAppLink(rawNumber: string | null | undefined, text?: string): string | null {
  const number = normalizeWhatsAppNumber(rawNumber);
  if (!number) return null;
  const t = text?.trim();
  return t ? `https://wa.me/${number}?text=${encodeURIComponent(t)}` : `https://wa.me/${number}`;
}

/** Prefilled message: package name only, never personal or health data. */
export function paidMessageText(packageName: string | null | undefined): string {
  const name = packageName?.replace(/\s+/g, " ").trim().slice(0, 80);
  return name ? `Hello, I just paid for ${name}.` : "Hello, I just completed my payment.";
}
