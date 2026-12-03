"use server";

import { redirect } from "next/navigation";
import { isStaffMfaRequired } from "@/lib/env";
import { requireStaff, getMfaStatus } from "@/lib/staff/context";
import { INVALID_CODE_MESSAGE, mfaErrorMessage, normalizeTotpCode, qrImageSrc } from "@/lib/staff/mfa";
import { createClient } from "@/lib/supabase/server";
import type { CodeFormState, EnrollState } from "./form-state";

// These actions must work at aal1 (enrolling happens before there is a second factor), hence the path.
const PATH = "/panel/guvenlik";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

// NEVER log the code, the secret or the QR value in this file.

// Step 1: creates a TOTP factor and returns the QR image and the secret for manual entry.
export async function startEnrollAction(): Promise<EnrollState> {
  await requireStaff({ path: PATH });
  try {
    const supabase = await createClient();
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) return { error: mfaErrorMessage(listError) };
    if ((factors?.totp ?? []).length > 0) {
      return { error: "İki adımlı doğrulama zaten açık." };
    }
    // Drop abandoned, never-verified factors so retries do not pile up.
    for (const f of factors?.all ?? []) {
      if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
    if (error || !data) return { error: mfaErrorMessage(error) };
    return {
      enroll: { factorId: data.id, qrSrc: qrImageSrc(data.totp.qr_code), secret: data.totp.secret },
    };
  } catch {
    return { error: "İşlem tamamlanamadı. Biraz sonra tekrar deneyin." };
  }
}

// Step 2: the person types the first code from their app; on success the factor becomes verified.
export async function verifyEnrollAction(
  _prev: CodeFormState,
  formData: FormData,
): Promise<CodeFormState> {
  await requireStaff({ path: PATH });
  const code = normalizeTotpCode(text(formData, "code"));
  if (!code) return { fieldError: INVALID_CODE_MESSAGE };
  const factorId = text(formData, "factorId");
  if (!/^[0-9a-f-]{16,64}$/i.test(factorId)) {
    return { error: "Kurulum süresi dolmuş. Sayfayı yenileyip yeniden başlatın." };
  }
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) return { error: mfaErrorMessage(error) };
  } catch {
    return { error: "İşlem tamamlanamadı. Biraz sonra tekrar deneyin." };
  }
  redirect("/panel/guvenlik?durum=acildi");
}

// Turns 2FA off after re-verifying with a CURRENT code (also upgrades the session to aal2, which unenrolling needs).
export async function disableMfaAction(
  _prev: CodeFormState,
  formData: FormData,
): Promise<CodeFormState> {
  await requireStaff({ path: PATH });
  if (isStaffMfaRequired()) {
    return { error: "İki adımlı doğrulama zorunlu olduğu için kapatılamaz." };
  }
  const code = normalizeTotpCode(text(formData, "code"));
  if (!code) return { fieldError: INVALID_CODE_MESSAGE };
  try {
    const { factorId } = await getMfaStatus();
    if (!factorId) return { error: "İki adımlı doğrulama zaten kapalı." };
    const supabase = await createClient();
    const verified = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (verified.error) return { error: mfaErrorMessage(verified.error) };
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) return { error: mfaErrorMessage(error) };
  } catch {
    return { error: "İşlem tamamlanamadı. Biraz sonra tekrar deneyin." };
  }
  redirect("/panel/guvenlik?durum=kapandi");
}
