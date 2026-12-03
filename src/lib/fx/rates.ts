import type { CurrencyCode } from "@/lib/money";

// Pure helpers for the ESTIMATED lira value of a foreign-currency payment. The real settled lira amount
// will come from iyzico later (payments.settled_try_minor). The SQL function admin_month_numbers uses the
// same rule: the latest rate on or before the payment's Istanbul calendar day.

export type FxRateRow = { rateDate: string; currency: CurrencyCode; tryPerUnit: number };

const SCALE = 6;
const SCALE_FACTOR = BigInt(10) ** BigInt(SCALE);

// Exact decimal -> scaled integer (6 decimals, like numeric(18,6)), so rounding matches SQL round().
function scaledRate(rate: number): bigint | null {
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const [whole, frac = ""] = rate.toFixed(SCALE).split(".");
  return BigInt(whole) * SCALE_FACTOR + BigInt(frac);
}

// amountMinor (kurus/pence/cents) x rate -> kurus, rounded half up (same as Postgres round() on numeric).
// TRY returns the amount unchanged. null when there is no usable rate, never a guess.
export function estimateTryMinor(
  amountMinor: number,
  currency: CurrencyCode,
  rate: number | null | undefined,
): number | null {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) return null;
  if (currency === "TRY") return amountMinor;
  if (rate === null || rate === undefined) return null;
  const scaled = scaledRate(rate);
  if (scaled === null) return null;
  const product = BigInt(amountMinor) * scaled;
  const rounded = (product + SCALE_FACTOR / BigInt(2)) / SCALE_FACTOR;
  const result = Number(rounded);
  return Number.isSafeInteger(result) ? result : null;
}

// Latest rate whose rateDate is on or before `date` ('YYYY-MM-DD'), for one currency. A weekend or holiday
// therefore falls back to the previous business day. Input order does not matter. null when none exists.
export function rateOnOrBefore(
  rates: readonly FxRateRow[],
  currency: CurrencyCode,
  date: string,
): FxRateRow | null {
  let best: FxRateRow | null = null;
  for (const r of rates) {
    if (r.currency !== currency || r.rateDate > date) continue; // ISO dates compare chronologically
    if (best === null || r.rateDate > best.rateDate) best = r;
  }
  return best;
}

// Convenience: estimate for a payment made on `date` (Istanbul calendar day).
export function estimatePaymentTryMinor(
  rates: readonly FxRateRow[],
  amountMinor: number,
  currency: CurrencyCode,
  date: string,
): number | null {
  if (currency === "TRY") return estimateTryMinor(amountMinor, currency, null);
  return estimateTryMinor(amountMinor, currency, rateOnOrBefore(rates, currency, date)?.tryPerUnit);
}
