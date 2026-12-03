import { addDays, istanbulDateOf, parseIsoDate } from "@/lib/time/istanbul";
import { FX_CURRENCIES, type FxCurrency } from "./tcmb";

// Validation of the manual rate form (/panel/rakamlar/kurlar). Pure and unit tested.

export type FxFormErrors = Partial<Record<"rateDate" | "currency" | "rate", string>>;
export type FxInput = { rateDate: string; currency: FxCurrency; rate: string };

export const MAX_RATE = 10_000;
export const MIN_RATE_DATE = "2020-01-01";

// '41,2345' or '41.2345' (up to 6 decimals, > 0, < 10 000). No thousands separators: a rate is never that big.
export function parseRateInput(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,6})?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n < MAX_RATE ? n : null;
}

export function isFxCurrency(value: unknown): value is FxCurrency {
  return typeof value === "string" && (FX_CURRENCIES as readonly string[]).includes(value);
}

// `nowMs` is passed in so the check "not in the future" (Istanbul day) is testable.
export function validateFxInput(
  raw: { rateDate: unknown; currency: unknown; rate: unknown },
  nowMs: number,
): { ok: true; value: { rateDate: string; currency: FxCurrency; rate: string } } | { ok: false; errors: FxFormErrors } {
  const errors: FxFormErrors = {};
  const date = typeof raw.rateDate === "string" ? raw.rateDate.trim() : "";
  if (!parseIsoDate(date)) errors.rateDate = "Geçerli bir tarih seçin.";
  else if (date < MIN_RATE_DATE) errors.rateDate = "Tarih 2020'den önce olamaz.";
  else if (date > istanbulDateOf(nowMs)) errors.rateDate = "Gelecekteki bir tarih için kur girilemez.";

  if (!isFxCurrency(raw.currency)) errors.currency = "Para birimi GBP veya EUR olmalı.";

  const rate = parseRateInput(raw.rate);
  if (rate === null) errors.rate = "Kuru 1 birim için TL olarak girin, en fazla 6 ondalık. Örnek: 54,2210";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { rateDate: date, currency: raw.currency as FxCurrency, rate: rate!.toFixed(6) } };
}

// First day of the 14-day window shown on the rates page (today and the 13 days before it).
export function recentRatesFromDate(nowMs: number, days = 14): string {
  return addDays(istanbulDateOf(nowMs), -(days - 1));
}
