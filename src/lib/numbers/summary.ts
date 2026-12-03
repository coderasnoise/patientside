import { isCurrencyCode, type CurrencyCode } from "@/lib/money";

// Typed view of public.admin_month_numbers(...) (jsonb). Parsing is defensive: anything unexpected yields
// null so the page shows an error instead of wrong numbers.

export type CurrencyRevenue = {
  currency: CurrencyCode;
  count: number;
  amountMinor: number;
  /** null when at least one payment of this currency has no rate ('kur eksik'). */
  estimatedTryMinor: number | null;
  missingRateCount: number;
};
export type DisputedCurrency = { currency: CurrencyCode; count: number; amountMinor: number };
export type PackageNumbers = {
  packageId: string;
  name: string;
  count: number;
  estimatedTryMinor: number | null;
  missingRateCount: number;
};

export type MonthNumbers = {
  revenueByCurrency: CurrencyRevenue[];
  missingRateCurrencies: CurrencyCode[];
  /** Sum of the estimated lira revenue; null as soon as one currency lacks a rate. */
  revenueTryMinor: number | null;
  disputedCount: number;
  disputedByCurrency: DisputedCurrency[];
  lawyerCostTryMinor: number;
  /** revenueTryMinor - lawyerCostTryMinor; null when the revenue is unknown. */
  netTryMinor: number | null;
  packages: PackageNumbers[];
  newPatients: number;
  leadsCreated: number;
  conversionRate: number | null;
  firstMessageWaiting: number;
  firstMessageOverdue: number;
  abandonedPayments: number;
};

// New patients / leads created in the month; null (shown as '—') when there are no leads.
// Note: new patients can come from leads created earlier, so the ratio can exceed 100 %.
export function conversionRate(newPatients: number, leads: number): number | null {
  if (!Number.isFinite(newPatients) || !Number.isFinite(leads) || leads <= 0) return null;
  return newPatients / leads;
}

export function netTryMinor(revenueTryMinor: number | null, lawyerCostTryMinor: number): number | null {
  return revenueTryMinor === null ? null : revenueTryMinor - lawyerCostTryMinor;
}

export function formatPercent(rate: number | null): string {
  if (rate === null) return "—";
  return new Intl.NumberFormat("tr-TR", { style: "percent", maximumFractionDigits: 1 }).format(rate);
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const numOrNull = (v: unknown): number | null | undefined => (v === null ? null : (num(v) ?? undefined));

export function parseMonthNumbers(raw: unknown): MonthNumbers | null {
  if (!isObj(raw)) return null;
  try {
    const rows = (key: string): Obj[] => {
      const v = raw[key];
      if (!Array.isArray(v) || !v.every(isObj)) throw new Error(key);
      return v as Obj[];
    };
    const need = (key: string): number => {
      const n = num(raw[key]);
      if (n === null) throw new Error(key);
      return n;
    };
    const cur = (o: Obj): CurrencyCode => {
      if (!isCurrencyCode(o.currency)) throw new Error("currency");
      return o.currency;
    };
    const field = (o: Obj, key: string): number => {
      const n = num(o[key]);
      if (n === null) throw new Error(key);
      return n;
    };
    const optional = (o: Obj, key: string): number | null => {
      const n = numOrNull(o[key]);
      if (n === undefined) throw new Error(key);
      return n;
    };

    const revenueByCurrency = rows("revenue_by_currency").map((o) => ({
      currency: cur(o),
      count: field(o, "count"),
      amountMinor: field(o, "amount_minor"),
      estimatedTryMinor: optional(o, "estimated_try_minor"),
      missingRateCount: field(o, "missing_rate_count"),
    }));
    const missing = raw.missing_rate_currencies;
    if (!Array.isArray(missing) || !missing.every(isCurrencyCode)) throw new Error("missing");
    const revenueTry = optional(raw, "revenue_try_minor");
    const lawyerCost = need("lawyer_cost_try_minor");
    const newPatients = need("new_patients");
    const leads = need("leads_created");
    return {
      revenueByCurrency,
      missingRateCurrencies: missing as CurrencyCode[],
      revenueTryMinor: revenueTry,
      disputedCount: need("disputed_count"),
      disputedByCurrency: rows("disputed_by_currency").map((o) => ({
        currency: cur(o),
        count: field(o, "count"),
        amountMinor: field(o, "amount_minor"),
      })),
      lawyerCostTryMinor: lawyerCost,
      netTryMinor: netTryMinor(revenueTry, lawyerCost),
      packages: rows("packages").map((o) => ({
        packageId: String(o.package_id),
        name: String(o.name),
        count: field(o, "count"),
        estimatedTryMinor: optional(o, "estimated_try_minor"),
        missingRateCount: field(o, "missing_rate_count"),
      })),
      newPatients,
      leadsCreated: leads,
      conversionRate: conversionRate(newPatients, leads),
      firstMessageWaiting: need("first_message_waiting"),
      firstMessageOverdue: need("first_message_overdue"),
      abandonedPayments: need("abandoned_payments"),
    };
  } catch {
    return null;
  }
}
