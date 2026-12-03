"use server";

import { redirect } from "next/navigation";
import { getMfaStatus, requireStaff } from "@/lib/staff/context";
import { INVALID_CODE_MESSAGE, mfaErrorMessage, normalizeTotpCode, panelNextPath } from "@/lib/staff/mfa";
import { createClient } from "@/lib/supabase/server";
import type { ChallengeFormState } from "./form-state";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

// NEVER log the code in this file.
export async function verifyChallengeAction(
  _prev: ChallengeFormState,
  formData: FormData,
): Promise<ChallengeFormState> {
  await requireStaff({ path: "/panel/mfa-dogrula" });
  const code = normalizeTotpCode(text(formData, "code"));
  if (!code) return { fieldError: INVALID_CODE_MESSAGE };
  try {
    // The factor id comes from the session's own factor list, never from the form.
    const { factorId } = await getMfaStatus();
    if (!factorId) return { error: "İki adımlı doğrulama kaydı bulunamadı." };
    const supabase = await createClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) return { error: mfaErrorMessage(error) };
  } catch {
    return { error: "İşlem tamamlanamadı. Biraz sonra tekrar deneyin." };
  }
  redirect(panelNextPath(text(formData, "next")));
}
