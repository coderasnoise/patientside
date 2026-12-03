"use server";

import { revalidatePath } from "next/cache";
import { getSiteUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/staff/context";
import { STAFF_GENERIC_ERROR, staffDbErrorMessage } from "@/lib/staff/db-errors";
import { findAuthUserIdByEmail } from "@/lib/staff/team";
import {
  validateActiveChange,
  validateAddStaff,
  validateRoleChange,
} from "@/lib/staff/validation";
import type { StaffFormState } from "./form-state";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

export async function addStaffAction(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  await requireAdmin(); // the action re-checks; it never trusts the page that rendered it

  const raw = { fullName: text(formData, "fullName"), email: text(formData, "email"), role: text(formData, "role") };
  const parsed = validateAddStaff(raw);
  if (!parsed.ok) return { fieldErrors: parsed.errors, values: raw };
  const { fullName, email, role } = parsed.value;
  const values = { fullName, email, role };

  try {
    const admin = createAdminClient();
    const redirectTo = `${getSiteUrl()}/auth/confirm?next=/panel/sifre-belirle`;
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: { full_name: fullName },
    });

    let userId: string | undefined;
    let existing = false;

    if (inviteError) {
      const alreadyRegistered =
        inviteError.code === "email_exists" || /already (been )?registered/i.test(inviteError.message);
      if (inviteError.status === 429) {
        return { error: "Çok fazla davet gönderildi. Birkaç dakika sonra tekrar deneyin.", values };
      }
      if (!alreadyRegistered) return { error: STAFF_GENERIC_ERROR, values };
      // The e-mail already has an account: never create a duplicate, reuse it.
      const found = await findAuthUserIdByEmail(admin, email);
      if (!found) return { error: STAFF_GENERIC_ERROR, values };
      userId = found;
      existing = true;
    } else {
      userId = invited.user?.id;
    }
    if (!userId) return { error: STAFF_GENERIC_ERROR, values };

    const { data: current } = await admin
      .from("staff")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (current) {
      return { error: "Bu e-posta adresi zaten ekipte kayıtlı.", values };
    }

    const { error: insertError } = await admin
      .from("staff")
      .insert({ user_id: userId, full_name: fullName, role, active: true });
    if (insertError) return { error: staffDbErrorMessage(insertError), values };

    revalidatePath("/panel/ekip");
    return {
      ok: true,
      message: existing
        ? "Bu e-posta ile zaten bir hesap vardı. Yeni hesap açılmadı, mevcut hesap ekibe eklendi. Davet e-postası gönderilmedi; kişi mevcut şifresiyle giriş yapabilir."
        : "Davet e-postası gönderildi. Kişi bağlantıya tıklayıp şifresini belirleyecek.",
    };
  } catch {
    return { error: STAFF_GENERIC_ERROR, values };
  }
}

async function updateStaff(
  userId: string,
  patch: { role: "admin" | "employee" } | { active: boolean },
): Promise<StaffFormState> {
  try {
    // The user-session client on purpose: RLS (admin only) and the DB guard
    // trigger (own role, last admin) apply to the signed-in admin.
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("staff")
      .update(patch)
      .eq("user_id", userId)
      .select("user_id");
    if (error) return { error: staffDbErrorMessage(error) };
    if (!data || data.length === 0) return { error: "Çalışan bulunamadı." };
  } catch {
    return { error: STAFF_GENERIC_ERROR };
  }
  revalidatePath("/panel/ekip");
  return { ok: true, message: "Kaydedildi." };
}

export async function changeRoleAction(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  await requireAdmin();
  const parsed = validateRoleChange(text(formData, "userId"), text(formData, "role"));
  if (!parsed.ok) return { error: parsed.error };
  return updateStaff(parsed.value.userId, { role: parsed.value.role });
}

export async function setActiveAction(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  await requireAdmin();
  const parsed = validateActiveChange(text(formData, "userId"), text(formData, "active"));
  if (!parsed.ok) return { error: parsed.error };
  return updateStaff(parsed.value.userId, { active: parsed.value.active });
}
