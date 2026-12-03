import Link from "next/link";
import { headers } from "next/headers";
import { linkClass } from "@/components/auth/ui";
import { countryFromHeaders, resolveCurrency } from "@/lib/currency/suggest";
import { getPublicPackages } from "@/lib/packages/queries";
import type { PackageInfo } from "@/lib/packages/mapping";
import { buildPackageTeaser, type TeaserItem } from "@/lib/site/teaser";
import type { CurrencyCode } from "@/lib/money";

export function PackageTeaserView({
  items,
  currency,
  failed,
}: {
  items: TeaserItem[] | null;
  currency: CurrencyCode;
  failed?: boolean;
}) {
  if (failed || items === null) {
    return (
      <p className="text-base text-zinc-700 dark:text-zinc-300">
        We could not load the packages right now.{" "}
        <Link href="/packages" className={linkClass}>
          Try the packages page
        </Link>
        .
      </p>
    );
  }
  if (items.length === 0) {
    return (
      <p className="text-base text-zinc-700 dark:text-zinc-300">
        Our packages will appear here soon. Please check back shortly.
      </p>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((p) => (
        <li
          key={p.id}
          className="flex flex-col gap-1 rounded-lg border border-zinc-300 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900"
        >
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">{p.name}</h3>
          <p className="text-base text-zinc-700 dark:text-zinc-300">
            {p.fromPrice ? `From ${p.fromPrice}` : `Not available in ${currency}`}
          </p>
        </li>
      ))}
    </ul>
  );
}

// Reads the cached public catalogue and the visitor's suggested currency (request time, so render it
// inside a Suspense boundary).
export async function PackageTeaser() {
  const h = await headers();
  const { currency } = resolveCurrency(undefined, countryFromHeaders(h));
  let packages: PackageInfo[] | null = null;
  try {
    packages = await getPublicPackages();
  } catch {
    packages = null;
  }
  return (
    <PackageTeaserView
      items={packages === null ? null : buildPackageTeaser(packages, currency)}
      currency={currency}
    />
  );
}
