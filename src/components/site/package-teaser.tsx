import Link from "next/link";
import { headers } from "next/headers";
import { linkClass } from "@/components/auth/ui";
import { countryFromHeaders, resolveCurrency } from "@/lib/currency/suggest";
import { getPublicPackages } from "@/lib/packages/queries";
import type { PackageInfo } from "@/lib/packages/mapping";
import { buildPackageTeaser, type TeaserItem } from "@/lib/site/teaser";
import type { CurrencyCode } from "@/lib/money";

const card = "flex flex-col gap-6 rounded-3xl border border-blue-900/10 bg-white p-6";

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
      <p className="rounded-3xl border border-blue-900/10 bg-white p-6 text-base text-blue-900/80">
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
      <p className="rounded-3xl border border-dashed border-blue-900/20 bg-white/60 p-6 text-base text-blue-900/80">
        Our packages will appear here soon. Please check back shortly.
      </p>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((p, i) => (
        <li key={p.id} className={card}>
          <div className="flex items-start justify-between gap-4">
            <h3 className="text-lg font-semibold text-balance text-blue-900">{p.name}</h3>
            <span aria-hidden="true" className="caption-3 text-gold-700">
              0{i + 1}
            </span>
          </div>
          <div className="mt-auto flex items-end justify-between gap-4 border-t border-blue-900/10 pt-6">
            <p className="text-base text-blue-900/70">
              {p.fromPrice ? (
                <>
                  From <span className="text-2xl font-semibold text-blue-900 tabular-nums">{p.fromPrice}</span>
                </>
              ) : (
                `Not available in ${currency}`
              )}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PackageTeaserSkeleton() {
  return (
    <ul aria-busy="true" aria-label="Loading packages" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <li key={i} className={`${card} motion-safe:animate-pulse`}>
          <div className="h-6 w-2/3 rounded-full bg-blue-900/10" />
          <div className="mt-6 border-t border-blue-900/10 pt-6">
            <div className="h-8 w-1/2 rounded-full bg-blue-900/10" />
          </div>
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
