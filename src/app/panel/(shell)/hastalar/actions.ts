"use server";

import { revalidatePath } from "next/cache";
import { listStaffDirectory } from "@/lib/patients/data";
import { advisorChange } from "@/lib/patients/search";
import { validateLawyerInput, type LawyerErrors } from "@/lib/lawyers/validation";
import { requireAdmin, requireStaff } from "@/lib/staff/context";
import { isUuid } from "@/lib/staff/validation";
import { createClient } from "@/lib/supabase/server";

export type AdvisorFormState = { ok?: boolean; error?: string; message?: string } | undefined;

const GENERIC = "Kaydedilemedi. Biraz sonra tekrar deneyin.";

export async function changeAdvisorAction(
  _prev: AdvisorFormState,
  formData: FormData,
): Promise<AdvisorFormState> {
  await requireStaff(); // re-checked here; the action never trusts the page that rendered it
  try {
    const directory = await listStaffDirectory();
    const activeIds = new Set(directory.filter((s) => s.active).map((s) => s.userId.toLowerCase()));
    const parsed = advisorChange(formData.get("periodId"), formData.get("advisorId"), activeIds);
    if (!parsed.ok) return { error: parsed.error };
    const contactId = formData.get("contactId");

    // The user-session client on purpose: RLS (staff only) and column grants apply.
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("service_periods")
      .update({ advisor_staff_id: parsed.value.advisorId })
      .eq("id", parsed.value.periodId)
      .eq("status", "active")
      .select("id");
    if (error) return { error: GENERIC };
    if (!data || data.length === 0) return { error: "Aktif hizmet dönemi bulunamadı." };

    if (typeof contactId === "string") revalidatePath(`/panel/hastalar/${contactId}`);
    revalidatePath("/panel/hastalar");
    return { ok: true, message: "Danışman kaydedildi." };
  } catch {
    return { error: GENERIC };
  }
}

export type SimpleState = { ok?: boolean; error?: string; message?: string } | undefined;
export type LawyerFormState =
  | { ok?: boolean; error?: string; message?: string; errors?: LawyerErrors }
  | undefined;

const DENIED = "Bu işlem için yetkiniz yok.";

function refresh(contactId: unknown) {
  if (typeof contactId === "string" && isUuid(contactId)) revalidatePath(`/panel/hastalar/${contactId}`);
  revalidatePath("/panel/hastalar");
  revalidatePath("/panel");
}

// Task 3.9: staff marks the first message as sent. Idempotent: only a period whose value is still null is
// updated, so a second click (or a second staff member) never moves the timestamp. Task 3.10 will do this
// automatically when the template is sent.
export async function markFirstMessageSentAction(
  _prev: SimpleState,
  formData: FormData,
): Promise<SimpleState> {
  await requireStaff();
  const periodId = formData.get("periodId");
  if (!isUuid(periodId)) return { error: "Hizmet dönemi bulunamadı." };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("service_periods")
      .update({ first_message_sent_at: new Date().toISOString() })
      .eq("id", periodId)
      .is("first_message_sent_at", null)
      .select("id");
    if (error) return { error: error.code === "42501" ? DENIED : GENERIC };
    if (!data || data.length === 0) {
      // Either already marked (fine) or not visible to this user.
      const { data: row } = await supabase
        .from("service_periods")
        .select("first_message_sent_at")
        .eq("id", periodId)
        .maybeSingle();
      if (row?.first_message_sent_at) {
        refresh(formData.get("contactId"));
        return { ok: true, message: "İlk mesaj zaten gönderildi olarak işaretlenmişti." };
      }
      return { error: DENIED };
    }
    refresh(formData.get("contactId"));
    return { ok: true, message: "İlk mesaj gönderildi olarak işaretlendi." };
  } catch {
    return { error: GENERIC };
  }
}

// Task 3.14: payment objection flag (staff and admin), user session so RLS and the column grant apply.
export async function setPaymentDisputedAction(
  _prev: SimpleState,
  formData: FormData,
): Promise<SimpleState> {
  await requireStaff();
  const paymentId = formData.get("paymentId");
  const value = formData.get("disputed");
  if (!isUuid(paymentId) || (value !== "true" && value !== "false")) return { error: "Ödeme bulunamadı." };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("payments")
      .update({ disputed: value === "true" })
      .eq("id", paymentId)
      .select("id");
    if (error) return { error: error.code === "42501" ? DENIED : GENERIC };
    if (!data || data.length === 0) return { error: DENIED };
    refresh(formData.get("contactId"));
    return { ok: true, message: value === "true" ? "İtiraz işaretlendi." : "İtiraz kaldırıldı." };
  } catch {
    return { error: GENERIC };
  }
}

// Task 3.12: add or edit the lawyer of a service period. Cost is entered in TRY and stored in kurus.
export async function saveLawyerAction(
  _prev: LawyerFormState,
  formData: FormData,
): Promise<LawyerFormState> {
  await requireStaff();
  const parsed = validateLawyerInput({
    periodId: formData.get("periodId"),
    lawyerName: formData.get("lawyerName"),
    lawyerContact: formData.get("lawyerContact"),
    assignedDate: formData.get("assignedDate"),
    cost: formData.get("cost"),
  });
  if (!parsed.ok) return { error: "Formda eksik veya hatalı alan var.", errors: parsed.errors };
  const v = parsed.value;
  const lawyerId = formData.get("lawyerId");
  const fields = {
    lawyer_name: v.lawyerName,
    lawyer_contact: v.lawyerContact,
    assigned_at: v.assignedAt,
    cost_minor: v.costMinor,
  };
  try {
    const supabase = await createClient();
    if (typeof lawyerId === "string" && lawyerId !== "") {
      if (!isUuid(lawyerId)) return { error: "Avukat kaydı bulunamadı." };
      const { data, error } = await supabase
        .from("lawyer_assignments")
        .update(fields)
        .eq("id", lawyerId)
        .eq("service_period_id", v.periodId)
        .select("id");
      if (error) return { error: error.code === "42501" ? DENIED : GENERIC };
      if (!data || data.length === 0) return { error: DENIED };
    } else {
      const { error } = await supabase
        .from("lawyer_assignments")
        .insert({ service_period_id: v.periodId, ...fields });
      if (error) return { error: error.code === "42501" ? DENIED : GENERIC };
    }
    refresh(formData.get("contactId"));
    return { ok: true, message: "Avukat bilgisi kaydedildi." };
  } catch {
    return { error: GENERIC };
  }
}

// Only admins delete (RLS enforces it too; employees get a Turkish denial).
export async function deleteLawyerAction(
  _prev: SimpleState,
  formData: FormData,
): Promise<SimpleState> {
  await requireAdmin();
  const lawyerId = formData.get("lawyerId");
  if (!isUuid(lawyerId)) return { error: "Avukat kaydı bulunamadı." };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("lawyer_assignments").delete().eq("id", lawyerId).select("id");
    if (error) return { error: error.code === "42501" ? DENIED : GENERIC };
    if (!data || data.length === 0) return { error: DENIED };
    refresh(formData.get("contactId"));
    return { ok: true, message: "Avukat kaydı silindi." };
  } catch {
    return { error: GENERIC };
  }
}
