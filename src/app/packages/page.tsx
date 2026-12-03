import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { linkClass } from "@/components/auth/ui";
import { PackageList } from "@/components/packages/package-list";
import { countryFromHeaders, resolveCurrency } from "@/lib/currency/suggest";
import { getPublicPackages } from "@/lib/packages/queries";
import type { PackageInfo } from "@/lib/packages/mapping";

export const metadata = { title: "Packages | Patientside" };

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
        <h1 className="text-2xl font-semibold text-zinc-900">Choose a package</h1>
        <p className="text-base text-zinc-800">
          Pick the package that suits you and the currency you would like to pay in.
        </p>
      </div>
      <Suspense fallback={<p className="text-base text-zinc-800">Loading packages...</p>}>
        <Packages searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-zinc-800">
        <Link href="/" className={linkClass}>
          Back to home
        </Link>
      </p>
    </main>
  );
}
