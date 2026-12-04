"use server";

import { revalidatePath } from "next/cache";
import { buildHeader, composeBody, isUuidValue, validateBody, validateTranscript } from "@/lib/lawyer-summary/draft";
import { getSummaryContext } from "@/lib/lawyer-summary/data";
import { generateLawyerSummaryDraft } from "@/lib/lawyer-summary/generate";
import { requireAdmin, requireStaff } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

export type DraftFormState = { ok?: boolean; error?: string; message?: string; transcript?: string } | undefined;
export type SummaryFormState = { ok?: boolean; error?: string; message?: string } | undefined;

const GENERIC = "Kaydedilemedi. Biraz sonra tekrar deneyin.";
const DENIED = "Bu işlem için yetkiniz yok.";
const NOT_FOUND = "Özet bulunamadı.";

function refresh(contactId: string) {
  revalidatePath(`/panel/hastalar/${contactId}/avukat-ozeti`);
  revalidatePath(`/panel/hastalar/${contactId}`);
}

// Step 1: the pasted chat goes to Claude once; the answer is saved as a new draft. The chat itself is not stored.
export async function createDraftAction(_prev: DraftFormState, formData: FormData): Promise<DraftFormState> {
  await requireStaff();
  const contactId = formData.get("contactId");
  const periodId = formData.get("periodId");
  const rawTranscript = formData.get("transcript");
  const keep = typeof rawTranscript === "string" ? rawTranscript : "";
  if (!isUuidValue(contactId) || !isUuidValue(periodId)) return { error: "Hizmet dönemi bulunamadı.", transcript: keep };
  const transcript = validateTranscript(rawTranscript);
  if (!transcript.ok) return { error: transcript.error, transcript: keep };

  let ctx;
  try {
    ctx = await getSummaryContext(contactId, periodId);
  } catch {
    return { error: GENERIC, transcript: keep };
  }
  if (!ctx) return { error: "Hizmet dönemi bulunamadı.", transcript: keep };

  const draft = await generateLawyerSummaryDraft(transcript.value, { packageName: ctx.packageName });
  if (!draft.ok) return { error: draft.error, transcript: keep };

  const body = composeBody(buildHeader(ctx), draft.text);
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("lawyer_summaries")
      .insert({ service_period_id: periodId, ai_draft: body, body, model: draft.model ?? null });
    if (error) return { error: error.code === "42501" ? DENIED : GENERIC, transcript: keep };
  } catch {
    return { error: GENERIC, transcript: keep };
  }
  refresh(contactId);
  return { ok: true, message: "Taslak hazır. Aşağıda okuyup düzeltin, sonra onaylayın." };
}

type Parsed = { contactId: string; summaryId: string; body: string } | { error: string };

function parseSummaryForm(formData: FormData): Parsed {
  const contactId = formData.get("contactId");
  const summaryId = formData.get("summaryId");
  if (!isUuidValue(contactId) || !isUuidValue(summaryId)) return { error: NOT_FOUND };
  const body = validateBody(formData.get("body"));
  if (!body.ok) return { error: body.error };
  return { contactId, summaryId, body: body.value };
}

// Saves the corrected text. Any change sends an approved summary back to draft (database trigger).
export async function saveSummaryAction(_prev: SummaryFormState, formData: FormData): Promise<SummaryFormState> {
  await requireStaff();
  const parsed = parseSummaryForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("lawyer_summaries")
      .update({ body: parsed.body })
      .eq("id", parsed.summaryId)
      .is("sent_at", null)
      .select("status");
    if (error) return { error: error.code === "42501" ? DENIED : GENERIC };
    if (!data || data.length === 0) return { error: NOT_FOUND };
    refresh(parsed.contactId);
    return {
      ok: true,
      message: data[0].status === "approved" ? "Kaydedildi. Metin değişmediği için onay duruyor." : "Kaydedildi. Göndermeden önce onaylayın.",
    };
  } catch {
    return { error: GENERIC };
  }
}

// Saves the text shown in the form, then approves exactly that text. Needs the "I read and corrected it" box.
export async function approveSummaryAction(_prev: SummaryFormState, formData: FormData): Promise<SummaryFormState> {
  await requireStaff();
  const parsed = parseSummaryForm(formData);
  if ("error" in parsed) return { error: parsed.error };
  if (formData.get("reviewed") !== "on") {
    return { error: "Onaylamak için taslağı okuyup düzelttiğinizi işaretleyin." };
  }
  try {
    const supabase = await createClient();
    const save = await supabase
      .from("lawyer_summaries")
      .update({ body: parsed.body })
      .eq("id", parsed.summaryId)
      .is("sent_at", null)
      .select("updated_at");
    if (save.error) return { error: save.error.code === "42501" ? DENIED : GENERIC };
    if (!save.data || save.data.length === 0) return { error: NOT_FOUND };
    const { data, error } = await supabase
      .from("lawyer_summaries")
      .update({ status: "approved" })
      .eq("id", parsed.summaryId)
      // Approve only the version just saved (a colleague's later edit changes updated_at).
      .eq("updated_at", save.data[0].updated_at)
      .is("sent_at", null)
      .select("id");
    if (error) return { error: error.code === "42501" ? DENIED : GENERIC };
    if (!data || data.length === 0) return { error: "Metin bu arada değişti. Sayfayı yenileyip tekrar deneyin." };
    refresh(parsed.contactId);
    return { ok: true, message: "Özet onaylandı." };
  } catch {
    return { error: GENERIC };
  }
}

// Admin only (RLS enforces it too).
export async function deleteSummaryAction(_prev: SummaryFormState, formData: FormData): Promise<SummaryFormState> {
  await requireAdmin();
  const contactId = formData.get("contactId");
  const summaryId = formData.get("summaryId");
  if (!isUuidValue(contactId) || !isUuidValue(summaryId)) return { error: NOT_FOUND };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("lawyer_summaries").delete().eq("id", summaryId).select("id");
    if (error) return { error: error.code === "42501" ? DENIED : GENERIC };
    if (!data || data.length === 0) return { error: DENIED };
    refresh(contactId);
    return { ok: true, message: "Özet silindi." };
  } catch {
    return { error: GENERIC };
  }
}
