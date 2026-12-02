import { CURRENCIES, isCurrencyCode, type CurrencyCode } from "@/lib/money";

// Euro area members (ISO 3166-1 alpha-2).
const EUROZONE = new Set([
  "AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES",
]);

export function currencyForCountry(country: string | null | undefined): CurrencyCode {
  const c = country?.trim().toUpperCase();
  if (!c) return "GBP";
  if (c === "GB") return "GBP";
  if (c === "TR") return "TRY";
  if (EUROZONE.has(c)) return "EUR";
  return "GBP";
}

export function countryFromHeaders(h: { get(name: string): string | null }): string | null {
  return h.get("x-vercel-ip-country") || h.get("cf-ipcountry") || null;
}

// The explicit parameter always wins over the automatic suggestion.
export function resolveCurrency(
  param: string | string[] | undefined,
  country: string | null | undefined,
): { currency: CurrencyCode; suggested: boolean } {
  const value = Array.isArray(param) ? param[0] : param;
  if (isCurrencyCode(value)) return { currency: value, suggested: false };
  return { currency: currencyForCountry(country), suggested: true };
}

export { CURRENCIES };
