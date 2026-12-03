import Link from "next/link";
import { Suspense } from "react";
import { AuthShell, FormMessage, buttonClass, linkClass } from "@/components/auth/ui";
import { getWhatsAppNumber } from "@/lib/env";
import { isUuid } from "@/lib/packages/mapping";
import { createClient } from "@/lib/supabase/server";
import { buildWhatsAppLink, paidMessageText } from "@/lib/whatsapp/link";

export const metadata = { title: "Payment result | Patientside" };

type SearchParams = Promise<{ payment?: string | string[] }>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

async function ResultContent({ searchParams }: { searchParams: SearchParams }) {
  const id = first((await searchParams).payment);
  let status: string | null = null;
  let retry: string | null = null;
  let accessUntil: string | null = null;
  let packageName: string | null = null;
  let errored = false;
  if (isUuid(id)) {
    try {
      const supabase = await createClient();
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) {
        // RLS: a patient only sees their own payments.
        const { data, error } = await supabase
          .from("payments")
          .select("status, package_id, currency, packages(name)")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        if (data) {
          status = data.status;
          const pkg = data.packages as { name?: string } | { name?: string }[] | null;
          packageName = (Array.isArray(pkg) ? pkg[0]?.name : pkg?.name) ?? null;
          retry = `/checkout/pay?${new URLSearchParams({ package: data.package_id, currency: data.currency })}`;
          if (data.status === "succeeded") {
            // RLS: a patient only sees their own service periods. A missing row is not an error.
            const { data: period } = await supabase
              .from("service_periods")
              .select("ends_at")
              .eq("payment_id", id)
              .maybeSingle();
            if (period?.ends_at) accessUntil = formatDate(period.ends_at);
          }
        }
      }
    } catch {
      errored = true;
    }
  }

  if (errored) return <FormMessage kind="error">Something went wrong. Please try again in a moment.</FormMessage>;
  if (!status) {
    return (
      <>
        <FormMessage kind="error">We could not find this payment. Please sign in with the account you paid with.</FormMessage>
        <p className="text-base text-zinc-800">
          <Link href="/packages" className={linkClass}>Back to packages</Link>
        </p>
      </>
    );
  }
  if (status === "succeeded") {
    const whatsappLink = buildWhatsAppLink(getWhatsAppNumber(), paidMessageText(packageName));
    return (
      <>
        <FormMessage kind="info">Payment received. Thank you.</FormMessage>
        <dl className="flex flex-col gap-2 text-base text-zinc-800">
          {packageName && (
            <div>
              <dt className="text-sm font-medium text-zinc-900">Package</dt>
              <dd>{packageName}</dd>
            </div>
          )}
          {accessUntil && (
            <div>
              <dt className="text-sm font-medium text-zinc-900">Access until</dt>
              <dd>{accessUntil}</dd>
            </div>
          )}
        </dl>
        <p className="text-base text-zinc-800">We will message you within 24 hours of your payment.</p>
        {whatsappLink ? (
          <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className={buttonClass}>
            Message us on WhatsApp
          </a>
        ) : (
          <p className="text-base text-zinc-800">We will contact you on WhatsApp shortly.</p>
        )}
      </>
    );
  }
  if (status === "pending") {
    return (
      <>
        <FormMessage kind="info">We are confirming your payment.</FormMessage>
        <p className="text-base text-zinc-800">
          <Link href={`/checkout/result?payment=${id}`} className={linkClass}>Refresh</Link>
        </p>
      </>
    );
  }
  return (
    <>
      <FormMessage kind="error">The payment was not completed.</FormMessage>
      <p className="text-base text-zinc-800">
        <Link href={retry ?? "/packages"} className={linkClass}>Try again</Link>
      </p>
    </>
  );
}

export default function ResultPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthShell title="Payment">
      <Suspense fallback={<p className="text-base text-zinc-800">Loading...</p>}>
        <ResultContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
