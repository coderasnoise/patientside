"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/staff/context";
import { validateStaffPassword } from "@/lib/staff/validation";
import type { PasswordFormState } from "./form-state";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

export async function setPasswordAction(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  await requireStaff();
  const password = text(formData, "password");
  const problem = validateStaffPassword(password, text(formData, "confirm"));
  if (problem) return { fieldError: problem };

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      if (error.code === "same_password") {
        return { fieldError: "Yeni şifre eskisiyle aynı olamaz." };
      }
      if (error.code === "weak_password") {
        return { fieldError: "Bu şifre çok zayıf. Daha uzun ve farklı bir şifre seçin." };
      }
      return { error: "Şifre kaydedilemedi. Bağlantı süresi dolmuş olabilir; yöneticiden yeni davet isteyin." };
    }
  } catch {
    return { error: "Şifre kaydedilemedi. Biraz sonra tekrar deneyin." };
  }
  redirect("/panel");
}
