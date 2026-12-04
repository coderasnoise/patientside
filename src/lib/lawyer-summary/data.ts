import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { SummaryContext } from "./draft";

export type SummaryRow = {
  id: string;
  aiDraft: string;
  body: string;
  status: "draft" | "approved";
  model: string | null;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  approvedBy: string | null;
  createdBy: string | null;
  sentAt: string | null;
  sentTo: string | null;
};

export type SummaryPeriod = {
  id: string;
  packageName: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  lawyers: Array<{ name: string; contact: string | null }>;
};

export type SummaryPage = {
  contactId: string;
  fullName: string | null;
  country: string | null;
  periods: SummaryPeriod[];
};

type PkgRel = { name: string } | { name: string }[] | null;
const pkgName = (p: PkgRel): string | null => (Array.isArray(p) ? (p[0]?.name ?? null) : (p?.name ?? null));

// Contact + its periods (newest first) with their lawyers. User session client: RLS (staff only) applies.
export async function getSummaryPage(contactId: string): Promise<SummaryPage | null> {
  const supabase = await createClient();
  const { data: c, error } = await supabase
    .from("contacts")
    .select("id, full_name, country")
    .eq("id", contactId)
    .maybeSingle();
  if (error) throw error;
  if (!c) return null;
  const { data: periods, error: pErr } = await supabase
    .from("service_periods")
    .select("id, starts_at, ends_at, status, packages(name), lawyer_assignments(lawyer_name, lawyer_contact, assigned_at)")
    .eq("contact_id", contactId)
    .order("starts_at", { ascending: false });
  if (pErr) throw pErr;
  type LawRel = { lawyer_name: string; lawyer_contact: string | null; assigned_at: string };
  return {
    contactId: c.id,
    fullName: c.full_name ?? null,
    country: c.country ?? null,
    periods: (periods ?? []).map((p) => ({
      id: p.id,
      packageName: pkgName(p.packages as PkgRel),
      startsAt: p.starts_at,
      endsAt: p.ends_at,
      status: p.status,
      lawyers: ((p.lawyer_assignments as LawRel[] | null) ?? [])
        .slice()
        .sort((a, b) => a.assigned_at.localeCompare(b.assigned_at))
        .map((l) => ({ name: l.lawyer_name, contact: l.lawyer_contact ?? null })),
    })),
  };
}

export async function listSummaries(periodId: string): Promise<SummaryRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lawyer_summaries")
    .select("id, ai_draft, body, status, model, created_at, updated_at, approved_at, approved_by, created_by, sent_at, sent_to")
    .eq("service_period_id", periodId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    aiDraft: r.ai_draft,
    body: r.body,
    status: r.status === "approved" ? "approved" : "draft",
    model: r.model ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    approvedAt: r.approved_at ?? null,
    approvedBy: r.approved_by ?? null,
    createdBy: r.created_by ?? null,
    sentAt: r.sent_at ?? null,
    sentTo: r.sent_to ?? null,
  }));
}

// The header context of one period of one contact; null when the period is not this contact's.
export async function getSummaryContext(contactId: string, periodId: string): Promise<SummaryContext | null> {
  const page = await getSummaryPage(contactId);
  const period = page?.periods.find((p) => p.id === periodId);
  if (!page || !period) return null;
  return {
    fullName: page.fullName,
    country: page.country,
    packageName: period.packageName,
    startsAt: period.startsAt,
    endsAt: period.endsAt,
  };
}
