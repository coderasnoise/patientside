import Link from "next/link";
import { Suspense } from "react";
import { AuthShell, FormMessage, linkClass } from "@/components/auth/ui";
import { isUuid } from "@/lib/packages/mapping";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Payment result | Patientside" };

type SearchParams = Promise<{ payment?: string | string[] }>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function ResultContent({ searchParams }: { searchParams: SearchParams }) {
  const id = first((await searchParams).payment);
  let status: string | null = null;
  let retry: string | null = null;
  let errored = false;
  if (isUuid(id)) {
    try {
      const supabase = await createClient();
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) {
        // RLS: a patient only sees their own payments.
        const { data, error } = await supabase
          .from("payments")
          .select("status, package_id, currency")
          .eq("id", id)
          .maybeSingle();
        if (error) throw error;
        if (data) {
          status = data.status;
          retry = `/checkout/pay?${new URLSearchParams({ package: data.package_id, currency: data.currency })}`;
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
    return <FormMessage kind="info">Payment received. Thank you.</FormMessage>;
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
