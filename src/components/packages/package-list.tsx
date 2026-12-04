import Link from "next/link";
import { buttonClass } from "@/components/auth/ui";
import { CURRENCIES, formatMoney, type CurrencyCode } from "@/lib/money";
import type { PackageInfo } from "@/lib/packages/mapping";

export function checkoutHref(packageId: string, currency: CurrencyCode): string {
  return `/checkout?package=${encodeURIComponent(packageId)}&currency=${currency}`;
}

// basePath/hash let the patient account screen reuse the switcher for its extra package cards.
export function CurrencySwitcher({
  current,
  basePath = "/packages",
  hash = "",
}: {
  current: CurrencyCode;
  basePath?: string;
  hash?: string;
}) {
  return (
    <nav aria-label="Currency" className="flex flex-wrap items-center gap-3">
      <span className="text-sm font-semibold text-blue-900">Currency</span>
      <ul className="flex gap-1 rounded-full border border-blue-900/10 bg-white p-1">
        {CURRENCIES.map((c) => (
          <li key={c}>
            <Link
              href={`${basePath}?currency=${c}${hash}`}
              aria-current={c === current ? "true" : undefined}
              className={
                c === current
                  ? "inline-flex min-h-10 min-w-16 items-center justify-center rounded-full bg-blue-700 px-4 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2"
                  : "inline-flex min-h-10 min-w-16 items-center justify-center rounded-full px-4 text-sm font-semibold text-blue-900/70 transition-colors duration-300 ease-brand hover:bg-blue-900/5 hover:text-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2"
              }
            >
              {c}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function PackageList({
  packages,
  currency,
  suggested,
}: {
  packages: PackageInfo[] | null;
  currency: CurrencyCode;
  suggested: boolean;
}) {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <CurrencySwitcher current={currency} />
        {suggested ? (
          <p className="text-sm text-blue-900/70">
            Prices shown in {currency} &ndash; change currency using the links above.
          </p>
        ) : null}
      </div>
      {packages === null ? (
        <p role="alert" className="rounded-3xl border border-red-700/30 bg-red-50 p-6 text-sm text-red-900">
          We could not load the packages right now. Please try again in a moment.
        </p>
      ) : packages.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-blue-900/20 bg-white/60 p-6 text-base text-blue-900/80">No packages are available at the moment. Please check back soon.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {packages.map((p) => {
            const price = p.prices[currency];
            return (
              <li key={p.id} className="flex">
                <article
                  aria-labelledby={`pkg-${p.id}`}
                  className="flex w-full flex-col gap-6 rounded-3xl border border-blue-900/10 bg-white p-6 transition-[border-color,transform] duration-500 ease-brand hover:-translate-y-1 hover:border-blue-900/20 sm:p-8"
                >
                  <div className="flex flex-col gap-3">
                    <h2 id={`pkg-${p.id}`} className="heading-6 text-balance text-blue-900">
                      {p.name}
                    </h2>
                    <p className="caption-3 text-gold-700">Duration: {p.durationDays} days</p>
                  </div>
                  {p.description ? <p className="text-pretty text-base text-blue-900/75">{p.description}</p> : null}
                  <div className="mt-auto flex flex-col gap-4 border-t border-blue-900/10 pt-6">
                    {price !== undefined ? (
                      <>
                        <p className="heading-4 tabular-nums text-blue-900">{formatMoney(price, currency)}</p>
                        <Link
                          href={checkoutHref(p.id, currency)}
                          className={buttonClass}
                          aria-label={`Choose ${p.name} in ${currency}`}
                        >
                          Choose
                        </Link>
                      </>
                    ) : (
                      <p className="text-sm text-blue-900/70">
                        Not available in {currency}. Try another currency above.
                      </p>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
