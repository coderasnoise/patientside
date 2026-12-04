import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { linkClass } from "@/components/auth/ui";
import { PackageList } from "@/components/packages/package-list";
import { PageIntro } from "@/components/site/page-intro";
import { PackageTeaserSkeleton } from "@/components/site/package-teaser";
import { countryFromHeaders, resolveCurrency } from "@/lib/currency/suggest";
import { getPublicPackages } from "@/lib/packages/queries";
import type { PackageInfo } from "@/lib/packages/mapping";
import { pageOpenGraph } from "@/lib/seo/metadata";
import { pageTitle } from "@/lib/site/config";

const DESCRIPTION =
  "Choose an independent consultancy package. Prices in GBP, EUR or TRY, paid by card via iyzico. The service starts immediately after payment and payments are non-refundable.";

export const metadata: Metadata = {
  title: pageTitle("Packages"),
  description: DESCRIPTION,
  alternates: { canonical: "/packages" },
  openGraph: pageOpenGraph({ title: pageTitle("Packages"), description: DESCRIPTION, path: "/packages" }),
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
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-12 px-4 pb-12 pt-12 sm:px-6 sm:pt-20">
      <PageIntro kicker="Packages" title="Choose a package">
        <p className="text-pretty text-lg text-blue-900/75">
          Pick the package that suits you and the currency you would like to pay in. We do not give medical advice
          or recommend clinics.
        </p>
        <p className="text-pretty text-sm text-blue-900/70">
          The service starts immediately after payment and payments are non-refundable. You confirm this before you
          pay.
        </p>
      </PageIntro>
      <Suspense fallback={<PackageTeaserSkeleton />}>
        <Packages searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-blue-900/80">
        <Link href="/" className={linkClass}>
          Back to home
        </Link>
      </p>
    </main>
  );
}
