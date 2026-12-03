import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { linkClass } from "@/components/auth/ui";
import { PackageList } from "@/components/packages/package-list";
import { countryFromHeaders, resolveCurrency } from "@/lib/currency/suggest";
import { getPublicPackages } from "@/lib/packages/queries";
import type { PackageInfo } from "@/lib/packages/mapping";
import { pageTitle } from "@/lib/site/config";

export const metadata: Metadata = {
  title: pageTitle("Packages"),
  description:
    "Choose an independent consultancy package. Prices in GBP, EUR or TRY, paid by card via iyzico. The service starts immediately after payment and payments are non-refundable.",
  alternates: { canonical: "/packages" },
};

type SearchParams = Promise<{ currency?: string | string[] }>;

async function Packages({ searchParams }: { searchParams: SearchParams }) {
  const { currency: param } = await searchParams;
  const h = await headers();
  const { currency, suggested } = resolveCurrency(param, countryFromHeaders(h));

  let packages: PackageInfo[] | null = null;
  try {
    packages = await getPublicPackages();
  } catch {
    packages = null;
  }

  return <PackageList packages={packages} currency={currency} suggested={suggested} />;
}

export default function PackagesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-balance text-3xl font-semibold text-zinc-900 dark:text-zinc-50">Choose a package</h1>
        <p className="text-pretty text-base text-zinc-800 dark:text-zinc-200">
          Pick the package that suits you and the currency you would like to pay in. We do not give medical advice
          or recommend clinics.
        </p>
        <p className="text-pretty text-sm text-zinc-700 dark:text-zinc-300">
          The service starts immediately after payment and payments are non-refundable. You confirm this before you
          pay.
        </p>
      </div>
      <Suspense fallback={<p className="text-base text-zinc-800 dark:text-zinc-200">Loading packages...</p>}>
        <Packages searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-zinc-800 dark:text-zinc-200">
        <Link href="/" className={linkClass}>
          Back to home
        </Link>
      </p>
    </main>
  );
}
