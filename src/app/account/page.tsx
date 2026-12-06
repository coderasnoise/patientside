import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { logOut } from "@/app/auth/actions";
import {
  AccessCard,
  AccountIntro,
  AccountSettings,
  AccountShell,
  ExtraPackages,
  PaymentHistory,
  PeriodHistory,
  PhoneNotice,
  ReviewSection,
} from "@/components/account/overview";
import { FormMessage } from "@/components/auth/ui";
import { getAccountOverview, type AccountOverview } from "@/lib/account/data";
import { accessSummary, pickAccountCurrency } from "@/lib/account/overview";
import { pickPeriodToReview } from "@/lib/reviews/eligibility";
import { countryFromHeaders, currencyForCountry } from "@/lib/currency/suggest";
import { getActivePackages } from "@/lib/packages/queries";
import type { PackageInfo } from "@/lib/packages/mapping";
import { currentTimeMs } from "@/lib/sla/now";

export const metadata = { title: "Account | Patientside" };

type SearchParams = Promise<{ phone?: string | string[]; currency?: string | string[] }>;

async function AccountContent({ searchParams }: { searchParams: SearchParams }) {
  const { phone, currency: currencyParam } = await searchParams;

  let overview: AccountOverview | null = null;
  let failed = false;
  try {
    overview = await getAccountOverview();
  } catch {
    failed = true;
  }
  if (!failed && !overview) redirect("/login?next=/account");
  if (failed || !overview) {
    return <FormMessage kind="error">Something went wrong. Please try again in a moment.</FormMessage>;
  }

  // Extra package cards read the live catalogue with the patient's session (not the cached public copy),
  // like checkout does, so a price an admin just changed shows the same amount checkout will charge.
  let packages: PackageInfo[] | null = null;
  try {
    packages = await getActivePackages();
  } catch {
    packages = null;
  }

  const h = await headers();
  const currency = pickAccountCurrency(currencyParam, overview.payments, currencyForCountry(countryFromHeaders(h)));
  const now = currentTimeMs();
  const summary = accessSummary(overview.periods, now);
  const toReview = pickPeriodToReview(overview.periods, overview.reviews, now);

  return (
    <>
      <AccountIntro email={overview.email} />
      {phone === "verified" ? <FormMessage kind="info">Phone verified</FormMessage> : null}
      <AccessCard summary={summary} />
      {overview.phoneVerified ? null : <PhoneNotice />}
      <ReviewSection toReview={toReview} reviews={overview.reviews} />
      <ExtraPackages packages={packages} currency={currency} hasActive={summary.state === "active"} />
      <PeriodHistory periods={overview.periods} now={now} />
      <PaymentHistory payments={overview.payments} />
      <AccountSettings />
    </>
  );
}

function AccountSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <p className="sr-only">Loading your account...</p>
      <div className="h-24 w-2/3 animate-pulse rounded-2xl bg-blue-900/5" />
      <div className="h-56 animate-pulse rounded-3xl bg-blue-900/10" />
      <div className="h-64 animate-pulse rounded-3xl bg-blue-900/5" />
    </div>
  );
}

export default function AccountPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AccountShell logOut={logOut}>
      <Suspense fallback={<AccountSkeleton />}>
        <AccountContent searchParams={searchParams} />
      </Suspense>
    </AccountShell>
  );
}
