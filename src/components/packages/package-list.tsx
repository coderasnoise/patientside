import Link from "next/link";
import { buttonClass } from "@/components/auth/ui";
import { CURRENCIES, formatMoney, type CurrencyCode } from "@/lib/money";
import type { PackageInfo } from "@/lib/packages/mapping";

export function checkoutHref(packageId: string, currency: CurrencyCode): string {
  return `/checkout?package=${encodeURIComponent(packageId)}&currency=${currency}`;
}

export function CurrencySwitcher({ current }: { current: CurrencyCode }) {
  return (
    <nav aria-label="Currency" className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">Currency:</span>
      <ul className="flex gap-2">
        {CURRENCIES.map((c) => (
          <li key={c}>
            <Link
              href={`/packages?currency=${c}`}
              aria-current={c === current ? "true" : undefined}
              className={
                c === current
                  ? "inline-flex rounded-md border border-blue-700 bg-blue-700 px-3 py-1 text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
                  : "inline-flex rounded-md border border-zinc-400 bg-white px-3 py-1 text-sm font-medium text-zinc-900 hover:bg-zinc-50 dark:border-zinc-500 dark:bg-transparent dark:text-zinc-50 dark:hover:bg-zinc-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <CurrencySwitcher current={currency} />
        {suggested ? (
          <p className="text-sm text-zinc-800 dark:text-zinc-200">
            Prices shown in {currency} &ndash; change currency using the links above.
          </p>
        ) : null}
      </div>
      {packages === null ? (
        <p role="alert" className="rounded-md border border-red-700 bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
          We could not load the packages right now. Please try again in a moment.
        </p>
      ) : packages.length === 0 ? (
        <p className="text-base text-zinc-800 dark:text-zinc-200">No packages are available at the moment. Please check back soon.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {packages.map((p) => {
            const price = p.prices[currency];
            return (
              <li key={p.id}>
                <article
                  aria-labelledby={`pkg-${p.id}`}
                  className="flex flex-col gap-3 rounded-md border border-zinc-300 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <h2 id={`pkg-${p.id}`} className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                    {p.name}
                  </h2>
                  {p.description ? <p className="text-base text-zinc-800 dark:text-zinc-200">{p.description}</p> : null}
                  <p className="text-sm text-zinc-800 dark:text-zinc-200">Duration: {p.durationDays} days</p>
                  {price !== undefined ? (
                    <>
                      <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">{formatMoney(price, currency)}</p>
                      <Link
                        href={checkoutHref(p.id, currency)}
                        className={`${buttonClass} sm:w-auto sm:self-start`}
                        aria-label={`Choose ${p.name} in ${currency}`}
                      >
                        Choose
                      </Link>
                    </>
                  ) : (
                    <p className="text-sm text-zinc-800 dark:text-zinc-200">
                      Not available in {currency}. Try another currency above.
                    </p>
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
