export const CURRENCIES = ["GBP", "EUR", "TRY"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === "string" && (CURRENCIES as readonly string[]).includes(value);
}

// All three supported currencies use 2 minor-unit decimals.
export function formatMoney(
  amountMinor: number,
  currency: CurrencyCode,
  locale = "en-GB",
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

// Largest amount in minor units: the database columns are 32-bit integers.
export const MAX_MINOR = 2_147_483_647;

// Parses an amount typed in MAJOR units into minor units (x100). Accepts '1.250,50' (Turkish), '1250.5',
// '1250', '1.250' (thousands dot), '0,5'. Rejects negatives, empty text, letters, more than 2 decimals and
// amounts that do not fit an int column. Zero is accepted here; callers that need > 0 check it themselves.
// Returns null when invalid.
export function parseMajorToMinor(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (s === "") return null;
  let normalized: string;
  if (/^\d+$/.test(s)) {
    normalized = s;
  } else if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s) || /^\d+,\d{1,2}$/.test(s)) {
    normalized = s.replace(/\./g, "").replace(",", "."); // 1.250,50 -> 1250.50
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    normalized = s.replace(/\./g, ""); // 1.250 -> 1250 (Turkish thousands separator)
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    normalized = s; // 1250.5
  } else {
    return null;
  }
  const [whole, frac = ""] = normalized.split(".");
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor < 0 || minor > MAX_MINOR) return null;
  return minor;
}

// For edit forms: 125050 -> '1250,50'. No thousands separator, so the value parses back unchanged.
export function minorToInput(minor: number): string {
  const whole = Math.floor(minor / 100);
  const frac = String(minor % 100).padStart(2, "0");
  return `${whole},${frac}`;
}
