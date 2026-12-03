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
  payment: {
    amountMinor: number;
    currency: CurrencyCode | null;
    status: string;
    disputed: boolean;
    paidAt: string | null;
  } | null;
  firstMessageSentAt: string | null;
  lawyers: PatientLawyer[];
};

export type PatientLawyer = {
  id: string;
  periodId: string;
  name: string;
  contact: string | null;
  assignedAt: string;
  costMinor: number; // always TRY, in kurus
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

  const [periodsRes, paymentsRes, lawyersRes] = await Promise.all([
    supabase
      .from("service_periods")
      .select(
        "id, starts_at, ends_at, status, advisor_staff_id, sales_staff_id, packages(name), first_message_sent_at, payments(amount_minor, currency, status, disputed, paid_at)",
      )
      .eq("contact_id", id)
      .order("starts_at", { ascending: false }),
    supabase
      .from("payments")
      .select("id, amount_minor, currency, status, disputed, created_at, paid_at, packages(name)")
      .eq("contact_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("lawyer_assignments")
      .select("id, service_period_id, lawyer_name, lawyer_contact, assigned_at, cost_minor")
      .order("assigned_at", { ascending: true }),
  ]);
  if (lawyersRes.error) throw lawyersRes.error;
  if (periodsRes.error) throw periodsRes.error;
  if (paymentsRes.error) throw paymentsRes.error;

  type PayRel = { amount_minor: number; currency: string; status: string; disputed: boolean; paid_at: string | null };
  const periodIds = new Set((periodsRes.data ?? []).map((r) => r.id));
  const lawyers: PatientLawyer[] = (lawyersRes.data ?? [])
    .filter((l) => periodIds.has(l.service_period_id))
    .map((l) => ({
      id: l.id,
      periodId: l.service_period_id,
      name: l.lawyer_name,
      contact: l.lawyer_contact ?? null,
      assignedAt: l.assigned_at,
      costMinor: l.cost_minor,
    }));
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
            paidAt: pay.paid_at ?? null,
          }
        : null,
      firstMessageSentAt: r.first_message_sent_at ?? null,
      lawyers: lawyers.filter((l) => l.periodId === r.id),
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

// ---- first-message queue (task 3.9) and disputed payments (task 3.14), user session, RLS applies.

export type QueueItem = {
  servicePeriodId: string;
  contactId: string;
  fullName: string | null;
  phone: string | null;
  packageName: string | null;
  advisorName: string | null;
  paidAt: string;
};

export async function getFirstMessageQueue(): Promise<QueueItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("first_message_queue");
  if (error) throw error;
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    servicePeriodId: String(r.service_period_id),
    contactId: String(r.contact_id),
    fullName: (r.full_name as string | null) ?? null,
    phone: (r.phone_e164 as string | null) ?? null,
    packageName: (r.package_name as string | null) ?? null,
    advisorName: (r.advisor_name as string | null) ?? null,
    paidAt: String(r.paid_at),
  }));
}

// Contacts (out of the given ids) that have at least one payment with the disputed flag.
export async function getDisputedContactIds(contactIds: string[]): Promise<Set<string>> {
  if (contactIds.length === 0) return new Set();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select("contact_id")
    .eq("disputed", true)
    .in("contact_id", contactIds);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.contact_id as string));
}
