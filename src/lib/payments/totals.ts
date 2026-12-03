import type { CurrencyCode } from "@/lib/money";

export type PaymentLike = {
  amountMinor: number;
  currency: CurrencyCode | null;
  status: string;
  disputed: boolean;
};

export type CurrencyTotals = {
  /** Succeeded payments without an objection. */
  confirmedMinor: number;
  /** Payments with an objection (flag set or status 'disputed') that were not failed/pending. Reported separately. */
  disputedMinor: number;
  confirmedCount: number;
  disputedCount: number;
};

// Sums per currency; currencies are never mixed. Only 'succeeded' payments (and those marked 'disputed')
// count; pending/failed/abandoned ones are ignored. A succeeded payment that has the disputed flag is
// counted ONLY in disputedMinor, so a total can never silently include money someone has objected to.
export function paymentTotals(payments: readonly PaymentLike[]): Partial<Record<CurrencyCode, CurrencyTotals>> {
  const out: Partial<Record<CurrencyCode, CurrencyTotals>> = {};
  for (const p of payments) {
    if (!p.currency) continue;
    const isDisputed = p.disputed || p.status === "disputed";
    if (!isDisputed && p.status !== "succeeded") continue;
    if (isDisputed && p.status !== "succeeded" && p.status !== "disputed") continue;
    const t = (out[p.currency] ??= { confirmedMinor: 0, disputedMinor: 0, confirmedCount: 0, disputedCount: 0 });
    if (isDisputed) {
      t.disputedMinor += p.amountMinor;
      t.disputedCount += 1;
    } else {
      t.confirmedMinor += p.amountMinor;
      t.confirmedCount += 1;
    }
  }
  return out;
}
