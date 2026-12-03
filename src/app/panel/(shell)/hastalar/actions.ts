"use server";

import { revalidatePath } from "next/cache";
import { listStaffDirectory } from "@/lib/patients/data";
import { advisorChange } from "@/lib/patients/search";
import { requireStaff } from "@/lib/staff/context";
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
