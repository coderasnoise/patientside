import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell, FormMessage, linkClass } from "@/components/auth/ui";
import { safeNextPath } from "@/lib/auth/redirect";
import { isCurrencyCode, formatMoney } from "@/lib/money";
import { getPackagePrice, type PackagePrice } from "@/lib/packages/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Checkout | Patientside" };

type SearchParams = Promise<{ package?: string | string[]; currency?: string | string[] }>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function BackToPackages({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FormMessage kind="error">{children}</FormMessage>
      <p className="text-base text-zinc-800">
        <Link href="/packages" className={linkClass}>
          Back to packages
        </Link>
      </p>
    </>
  );
}

async function CheckoutContent({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const packageId = first(sp.package);
  const currencyParam = first(sp.currency);

  const query = new URLSearchParams();
  if (packageId) query.set("package", packageId);
  if (currencyParam) query.set("currency", currencyParam);
  const checkoutUrl = `/checkout${query.size ? `?${query}` : ""}`;

  let userId: string | undefined;
  let verified = false;
  let failed = false;
  let price: PackagePrice | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id;
    if (userId) {
      const { data: contact, error } = await supabase
        .from("contacts")
        .select("phone_verified_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      verified = Boolean(contact?.phone_verified_at);
      if (verified && packageId && isCurrencyCode(currencyParam)) {
        price = await getPackagePrice(packageId, currencyParam);
      }
    }
  } catch {
    failed = true;
  }

  if (!failed && !userId) redirect(`/login?next=${encodeURIComponent(safeNextPath(checkoutUrl))}`);
  if (failed) {
    return (
      <FormMessage kind="error">
        Something went wrong. Please try again in a moment.
      </FormMessage>
    );
  }
  if (!verified) redirect("/account/phone");

  if (!packageId || !isCurrencyCode(currencyParam) || !price) {
    return (
      <BackToPackages>
        We could not find that package in the selected currency. It may no longer be available.
      </BackToPackages>
    );
  }

  return (
    <>
      <section aria-labelledby="summary-heading" className="flex flex-col gap-2 rounded-md border border-zinc-300 bg-white p-4">
        <h2 id="summary-heading" className="text-lg font-semibold text-zinc-900">
          {price.name}
        </h2>
        <dl className="flex flex-col gap-1 text-base text-zinc-800">
          <div className="flex justify-between gap-4">
            <dt>Duration</dt>
            <dd>{price.durationDays} days</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Price</dt>
            <dd className="font-semibold text-zinc-900">{formatMoney(price.amountMinor, price.currency)}</dd>
          </div>
        </dl>
      </section>
      <p className="rounded-md border border-zinc-300 bg-zinc-100 p-3 text-sm text-zinc-700">
        Payment arrives in the next step.
      </p>
      <p className="text-base text-zinc-800">
        <Link href={`/packages?currency=${price.currency}`} className={linkClass}>
          Choose a different package
        </Link>
      </p>
    </>
  );
}

export default function CheckoutPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthShell title="Checkout">
      <Suspense fallback={<p className="text-base text-zinc-800">Loading...</p>}>
        <CheckoutContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
