import "server-only";
import { isCurrencyCode } from "@/lib/money";
import { listOwnReviews } from "@/lib/reviews/data";
import type { OwnReview } from "@/lib/reviews/eligibility";
import { createClient } from "@/lib/supabase/server";
import type { AccountPayment, AccountPeriod } from "./overview";

export type AccountOverview = {
  email: string;
  phoneVerified: boolean;
  periods: AccountPeriod[];
  payments: AccountPayment[];
  /** The patient's own reviews (reviews_select_own). */
  reviews: OwnReview[];
};

type PkgRel = { name: string | null } | Array<{ name: string | null }> | null;
const pkgName = (p: PkgRel): string | null => (Array.isArray(p) ? (p[0]?.name ?? null) : (p?.name ?? null));

// The signed-in patient's own account data. Every read uses the patient's session, so RLS
// (contacts_select_own, payments_select_own, service_periods_select_own) limits rows to their own contact.
// Only columns the screen shows are selected: provider tokens and failure reasons stay out.
// A package that was later deactivated is hidden by packages_select_active, so its name comes back null
// and the screen shows a generic label. Returns null when nobody is signed in; throws on a database error.
export async function getAccountOverview(): Promise<AccountOverview | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return null;

  const { data: contact, error } = await supabase
    .from("contacts")
    .select("id, phone_verified_at")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;

  const base = { email: user.email ?? "", phoneVerified: Boolean(contact?.phone_verified_at) };
  if (!contact) return { ...base, periods: [], payments: [], reviews: [] };

  const [periodsRes, paymentsRes, reviews] = await Promise.all([
    supabase
      .from("service_periods")
      .select("id, starts_at, ends_at, status, packages(name)")
      .eq("contact_id", contact.id)
      .order("starts_at", { ascending: false }),
    supabase
      .from("payments")
      .select("id, amount_minor, currency, status, disputed, created_at, paid_at, packages(name)")
      .eq("contact_id", contact.id)
      .order("created_at", { ascending: false }),
    listOwnReviews(supabase, contact.id),
  ]);
  if (periodsRes.error) throw periodsRes.error;
  if (paymentsRes.error) throw paymentsRes.error;

  return {
    ...base,
    reviews,
    periods: (periodsRes.data ?? []).map((r) => ({
      id: r.id,
      packageName: pkgName(r.packages as PkgRel),
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      status: r.status,
    })),
    payments: (paymentsRes.data ?? []).map((r) => ({
      id: r.id,
      packageName: pkgName(r.packages as PkgRel),
      amountMinor: r.amount_minor,
      currency: isCurrencyCode(r.currency) ? r.currency : null,
      status: r.status,
      disputed: Boolean(r.disputed),
      createdAt: r.created_at,
      paidAt: r.paid_at ?? null,
    })),
  };
}
