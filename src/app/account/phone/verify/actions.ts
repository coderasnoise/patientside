"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  GENERIC_VERIFY_ERROR,
  INVALID_CODE_FORMAT,
  parseCodeInput,
  rateLimitMessage,
  verifyMessage,
} from "@/lib/phone/messages";
import {
  getPendingPhone,
  RateLimitError,
  requestPhoneCode,
  verifyPhoneCode,
} from "@/lib/phone/verification";

export type VerifyFormState = { error?: string; info?: string } | undefined;

// The user id always comes from the session, never from form input.
async function sessionUserId(): Promise<string | undefined> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user?.id;
}

export async function verifyPhoneCodeAction(
  _prev: VerifyFormState,
  formData: FormData,
): Promise<VerifyFormState> {
  const code = parseCodeInput(formData.get("code"));
  if (!code) return { error: INVALID_CODE_FORMAT };

  let userId: string | undefined;
  let result;
  try {
    userId = await sessionUserId();
    if (userId) {
      // The phone comes from the pending verification row, not from the form.
      const phone = await getPendingPhone(userId);
      if (!phone) {
        result = null;
      } else {
        result = await verifyPhoneCode(userId, phone, code);
      }
    }
  } catch {
    return { error: GENERIC_VERIFY_ERROR };
  }
  if (!userId) redirect("/login");
  if (!result) redirect("/account/phone");
  if (result.status === "ok") redirect("/account?phone=verified");
  return { error: verifyMessage(result) };
}

// useActionState passes (prevState, formData); this action needs neither.
export async function resendPhoneCodeAction(): Promise<VerifyFormState> {
  let userId: string | undefined;
  let phone: string | null = null;
  try {
    userId = await sessionUserId();
    if (userId) phone = await getPendingPhone(userId);
  } catch {
    return { error: "We could not send the code. Please try again in a moment." };
  }
  if (!userId) redirect("/login");
  if (!phone) redirect("/account/phone");
  try {
    await requestPhoneCode(userId, phone);
  } catch (e) {
    if (e instanceof RateLimitError) return { error: rateLimitMessage(e.retryAfterSeconds) };
    return { error: "We could not send the code. Please try again in a moment." };
  }
  return { info: "We sent a new code on WhatsApp." };
}
