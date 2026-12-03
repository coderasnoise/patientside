import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isCurrencyCode, type CurrencyCode } from "@/lib/money";
import { PAGE_SIZE, type PatientListParams } from "./search";

// All reads use the signed-in user's own session, so RLS decides what is visible.

export type PatientRow = {
  id: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  status: string;
  advisorName: string | null;
  activeUntil: string | null;
  createdAt: string;
};

export async function searchPatients(
  p: PatientListParams,
): Promise<{ rows: PatientRow[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_contacts", {
    p_query: p.q === "" ? null : p.q,
    p_status: p.status,
    p_limit: PAGE_SIZE,
    p_offset: (p.page - 1) * PAGE_SIZE,
  });
  if (error) throw error;
  const list = (data ?? []) as Array<Record<string, unknown>>;
  return {
    rows: list.map((r) => ({
      id: String(r.id),
      fullName: (r.full_name as string | null) ?? null,
      email: (r.email as string | null) ?? null,
      phone: (r.phone_e164 as string | null) ?? null,
      country: (r.country as string | null) ?? null,
      status: String(r.status),
      advisorName: (r.advisor_name as string | null) ?? null,
      activeUntil: (r.active_until as string | null) ?? null,
      createdAt: String(r.created_at),
    })),
    total: list.length > 0 ? Number(list[0].total_count) : 0,
  };
}

export type StaffOption = { userId: string; fullName: string | null; role: string; active: boolean };

export async function listStaffDirectory(): Promise<StaffOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_directory");
  if (error) throw error;
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    userId: String(r.user_id),
    fullName: (r.full_name as string | null) ?? null,
    role: String(r.role),
    active: Boolean(r.active),
  }));
}

export type PatientPayment = {
  id: string;
  amountMinor: number;
  currency: CurrencyCode | null;
  status: string;
  disputed: boolean;
  createdAt: string;
  paidAt: string | null;
  packageName: string | null;
};

export type PatientPeriod = {
  id: string;
  packageName: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  advisorId: string | null;
  salesId: string | null;
  payment: { amountMinor: number; currency: CurrencyCode | null; status: string; disputed: boolean } | null;
};

export type PatientCard = {
  id: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  status: string;
  paymentFollowupConsent: boolean;
  serviceMessagesConsent: boolean;
  createdAt: string;
  periods: PatientPeriod[];
  payments: PatientPayment[];
};

type PkgRel = { name: string | null } | Array<{ name: string | null }> | null;
const pkgName = (p: PkgRel): string | null => (Array.isArray(p) ? (p[0]?.name ?? null) : (p?.name ?? null));

export async function getPatientCard(id: string): Promise<PatientCard | null> {
  const supabase = await createClient();
  const { data: c, error } = await supabase
    .from("contacts")
    .select(
      "id, full_name, email, phone_e164, country, status, payment_followup_consent, service_messages_consent, created_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!c) return null;

  const [periodsRes, paymentsRes] = await Promise.all([
    supabase
      .from("service_periods")
      .select(
        "id, starts_at, ends_at, status, advisor_staff_id, sales_staff_id, packages(name), payments(amount_minor, currency, status, disputed)",
      )
      .eq("contact_id", id)
      .order("starts_at", { ascending: false }),
    supabase
      .from("payments")
      .select("id, amount_minor, currency, status, disputed, created_at, paid_at, packages(name)")
      .eq("contact_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (periodsRes.error) throw periodsRes.error;
  if (paymentsRes.error) throw paymentsRes.error;

  type PayRel = { amount_minor: number; currency: string; status: string; disputed: boolean };
  const periods: PatientPeriod[] = (periodsRes.data ?? []).map((r) => {
    const rel = r.payments as PayRel | PayRel[] | null;
    const pay = Array.isArray(rel) ? (rel[0] ?? null) : rel;
    return {
      id: r.id,
      packageName: pkgName(r.packages as PkgRel),
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      status: r.status,
      advisorId: r.advisor_staff_id ?? null,
      salesId: r.sales_staff_id ?? null,
      payment: pay
        ? {
            amountMinor: pay.amount_minor,
            currency: isCurrencyCode(pay.currency) ? pay.currency : null,
            status: pay.status,
            disputed: pay.disputed,
          }
        : null,
    };
  });

  const payments: PatientPayment[] = (paymentsRes.data ?? []).map((r) => ({
    id: r.id,
    amountMinor: r.amount_minor,
    currency: isCurrencyCode(r.currency) ? r.currency : null,
    status: r.status,
    disputed: r.disputed,
    createdAt: r.created_at,
    paidAt: r.paid_at ?? null,
    packageName: pkgName(r.packages as PkgRel),
  }));

  return {
    id: c.id,
    fullName: c.full_name ?? null,
    email: c.email ?? null,
    phone: c.phone_e164 ?? null,
    country: c.country ?? null,
    status: c.status,
    paymentFollowupConsent: Boolean(c.payment_followup_consent),
    serviceMessagesConsent: Boolean(c.service_messages_consent),
    createdAt: c.created_at,
    periods,
    payments,
  };
}
