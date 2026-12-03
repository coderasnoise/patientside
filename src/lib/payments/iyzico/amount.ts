import { CURRENCIES, type CurrencyCode } from "@/lib/money";

// Minor units (integer, 2 decimals for TRY/GBP/EUR) -> iyzico decimal string, e.g. 12050 -> "120.50".
export function minorToDecimalString(amountMinor: number, currency: CurrencyCode): string {
  if (!(CURRENCIES as readonly string[]).includes(currency)) throw new Error("unsupported currency");
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error("invalid amount");
  const whole = Math.floor(amountMinor / 100);
  const cents = String(amountMinor % 100).padStart(2, "0");
  return `${whole}.${cents}`;
}

// iyzico returns prices as JSON numbers or strings (e.g. 120, "120.0", 120.5). Returns minor units
// rounded to the nearest cent, or null when it is not a finite positive number.
export function decimalToMinor(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}
