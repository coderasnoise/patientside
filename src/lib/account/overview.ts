import { isCurrencyCode, type CurrencyCode } from "@/lib/money";

// Pure helpers for the patient's own account screen (/account). No database access here, so they can be
// tested without Supabase. The data comes from src/lib/account/data.ts (RLS: the patient's own rows only).

const DAY_MS = 24 * 60 * 60 * 1000;

export type AccountPeriod = {
  id: string;
  packageName: string | null;
  startsAt: string;
  endsAt: string;
  status: string; // 'active' | 'completed'
};

export type AccountPayment = {
  id: string;
  packageName: string | null;
  amountMinor: number;
  currency: CurrencyCode | null;
  status: string;
  disputed: boolean;
  createdAt: string;
  paidAt: string | null;
};

export type AccessSummary =
  | {
      state: "active";
      /** The period running now; null when the only active periods have not started yet. */
      current: AccountPeriod | null;
      /** Paid periods that start later (an extra package bought before the current one ends). */
      upcoming: AccountPeriod[];
      /** End of the last active period: settle_payment_success chains extra packages without gaps. */
      accessUntil: string;
      daysLeft: number;
    }
  | { state: "ended"; lastEndedAt: string }
  | { state: "none" };

const ms = (iso: string) => new Date(iso).getTime();

// A period counts as active while status is 'active' and ends_at is still ahead. The daily job marks
// expired periods 'completed', but until it runs an expired 'active' row must not show as running.
export function accessSummary(periods: readonly AccountPeriod[], now: number): AccessSummary {
  const valid = periods.filter((p) => Number.isFinite(ms(p.startsAt)) && Number.isFinite(ms(p.endsAt)));
  const live = valid
    .filter((p) => p.status === "active" && ms(p.endsAt) > now)
    .sort((a, b) => ms(a.startsAt) - ms(b.startsAt));
  if (live.length > 0) {
    const current = live.find((p) => ms(p.startsAt) <= now) ?? null;
    const upcoming = live.filter((p) => ms(p.startsAt) > now);
    const last = live.reduce((acc, p) => (ms(p.endsAt) > ms(acc.endsAt) ? p : acc));
    return {
      state: "active",
      current,
      upcoming,
      accessUntil: last.endsAt,
      daysLeft: Math.max(0, Math.ceil((ms(last.endsAt) - now) / DAY_MS)),
    };
  }
  if (valid.length > 0) {
    const lastEndedAt = valid.reduce((acc, p) => (ms(p.endsAt) > ms(acc.endsAt) ? p : acc)).endsAt;
    return { state: "ended", lastEndedAt };
  }
  return { state: "none" };
}

// Status as the patient sees it. "disputed" is shown as under review: the patient may not know a
// chargeback was raised by their bank, and the screen should not read as an accusation.
export type PaymentTone = "paid" | "pending" | "problem" | "neutral";

export function patientPaymentStatus(status: string, disputed: boolean): { label: string; tone: PaymentTone } {
  if (disputed || status === "disputed") return { label: "Under review", tone: "problem" };
  switch (status) {
    case "succeeded":
      return { label: "Paid", tone: "paid" };
    case "pending":
      return { label: "Processing", tone: "pending" };
    case "failed":
      return { label: "Failed", tone: "problem" };
    case "abandoned":
      return { label: "Not completed", tone: "neutral" };
    default:
      return { label: "Unknown", tone: "neutral" };
  }
}

// Dates on the patient screen match the payment result page: en-GB, day precision, UTC.
export function formatAccountDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function daysLeftText(days: number): string {
  if (days <= 0) return "Ends today";
  return days === 1 ? "1 day left" : `${days} days left`;
}

// Currency for the extra package cards: an explicit ?currency= wins, then the currency of the patient's
// most recent successful payment, then the country suggestion the public packages page uses.
export function pickAccountCurrency(
  param: string | string[] | undefined,
  payments: readonly AccountPayment[],
  fallback: CurrencyCode,
): CurrencyCode {
  const value = Array.isArray(param) ? param[0] : param;
  if (isCurrencyCode(value)) return value;
  const lastPaid = [...payments]
    .filter((p) => p.status === "succeeded" && p.currency)
    .sort((a, b) => ms(b.paidAt ?? b.createdAt) - ms(a.paidAt ?? a.createdAt))[0];
  return lastPaid?.currency ?? fallback;
}

// Periods newest first for the history list.
export function sortPeriodsNewestFirst(periods: readonly AccountPeriod[]): AccountPeriod[] {
  return [...periods].sort((a, b) => ms(b.startsAt) - ms(a.startsAt));
}
