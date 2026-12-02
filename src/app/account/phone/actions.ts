"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/phone/normalize";
import { RateLimitError, requestPhoneCode } from "@/lib/phone/verification";
import type { PhoneFormState } from "./form-state";

const GENERIC_ERROR = "We could not send the code. Please try again in a moment.";

export async function requestPhoneCodeAction(
  _prev: PhoneFormState,
  formData: FormData,
): Promise<PhoneFormState> {
  const raw = formData.get("phone");
  const phone = typeof raw === "string" ? raw : "";
  const result = normalizePhone(phone);
  if (!result.ok) return { fieldError: result.error, phone };

  // The user id always comes from the session, never from form input.
  let userId: string | undefined;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id;
  } catch {
    return { formError: GENERIC_ERROR, phone };
  }
  if (!userId) redirect("/login");

  try {
    await requestPhoneCode(userId, result.e164);
  } catch (e) {
    if (e instanceof RateLimitError) {
      const wait =
        e.retryAfterSeconds >= 120
          ? `${Math.ceil(e.retryAfterSeconds / 60)} minutes`
          : `${e.retryAfterSeconds} seconds`;
      return { formError: `Too many codes requested. Please wait ${wait} and try again.`, phone };
    }
    return { formError: GENERIC_ERROR, phone };
  }
  redirect("/account/phone/verify");
}
