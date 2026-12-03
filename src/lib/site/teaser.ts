import { formatMoney, type CurrencyCode } from "@/lib/money";
import type { PackageInfo } from "@/lib/packages/mapping";

export type TeaserItem = { id: string; name: string; fromPrice: string | null };

// Home page teaser: each package name with its price in the visitor's currency, or null when the package
// has no price in that currency (shown without a price rather than hidden).
export function buildPackageTeaser(packages: readonly PackageInfo[], currency: CurrencyCode): TeaserItem[] {
  return packages.map((p) => {
    const amount = p.prices[currency];
    return { id: p.id, name: p.name, fromPrice: amount === undefined ? null : formatMoney(amount, currency) };
  });
}
