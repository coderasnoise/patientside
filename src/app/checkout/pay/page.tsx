import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell, FormMessage } from "@/components/auth/ui";
import { safeNextPath } from "@/lib/auth/redirect";
import { isConsentFresh } from "@/lib/consent/logic";
import { isCurrencyCode } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Payment | Patientside" };

type SearchParams = Promise<{ package?: string | string[]; currency?: string | string[] }>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function PayContent({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const packageId = first(sp.package);
  const currency = first(sp.currency);
  const query = new URLSearchParams();
  if (packageId) query.set("package", packageId);
  if (currency) query.set("currency", currency);
  const checkoutUrl = `/checkout${query.size ? `?${query}` : ""}`;

  let userId: string | undefined;
  let latest: string | null = null;
  let failed = false;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id;
    if (userId) {
      // RLS: a patient reads only their own consent rows.
      const { data: rows, error } = await supabase
        .from("consent_records")
        .select("created_at")
        .eq("user_id", userId)
        .eq("kind", "no_refund_immediate_start")
        .eq("granted", true)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      latest = rows?.[0]?.created_at ?? null;
    }
  } catch {
    failed = true;
  }
  if (failed) return <FormMessage kind="error">Something went wrong. Please try again in a moment.</FormMessage>;
  if (!userId) redirect(`/login?next=${encodeURIComponent(safeNextPath(checkoutUrl))}`);
  if (!packageId || !isCurrencyCode(currency) || !isConsentFresh(latest)) redirect(checkoutUrl);

  return <p className="text-base text-zinc-800">Payment starts here.</p>;
}

export default function PayPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthShell title="Payment">
      <Suspense fallback={<p className="text-base text-zinc-800">Loading...</p>}>
        <PayContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
