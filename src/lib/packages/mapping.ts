import { isCurrencyCode, type CurrencyCode } from "@/lib/money";

export type PackagePrices = Partial<Record<CurrencyCode, number>>;

export type PackageInfo = {
  id: string;
  name: string;
  description: string | null;
  durationDays: number;
  prices: PackagePrices;
};

export type PackageRow = {
  id: string;
  name: string;
  description: string | null;
  duration_days: number;
  created_at?: string;
  package_prices: { currency: string; amount_minor: number }[] | null;
};

// Rows with unknown currencies or non-positive/non-integer amounts are dropped
// from the price map; the package itself is kept.
export function mapPackageRow(row: PackageRow): PackageInfo {
  const prices: PackagePrices = {};
  for (const p of row.package_prices ?? []) {
    if (isCurrencyCode(p.currency) && Number.isInteger(p.amount_minor) && p.amount_minor > 0) {
      prices[p.currency] = p.amount_minor;
    }
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    durationDays: row.duration_days,
    prices,
  };
}

export function mapPackageRows(rows: PackageRow[] | null | undefined): PackageInfo[] {
  return (rows ?? []).map(mapPackageRow);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export type PackagePrice = {
  packageId: string;
  name: string;
  durationDays: number;
  currency: CurrencyCode;
  amountMinor: number;
};

// Pure validation used by getPackagePrice: null when the package lacks a price.
export function pickPrice(pkg: PackageInfo | undefined, currency: CurrencyCode): PackagePrice | null {
  const amountMinor = pkg?.prices[currency];
  if (!pkg || amountMinor === undefined) return null;
  return {
    packageId: pkg.id,
    name: pkg.name,
    durationDays: pkg.durationDays,
    currency,
    amountMinor,
  };
}
