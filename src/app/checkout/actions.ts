"use server";

import { redirect } from "next/navigation";
import { validateConsentForm } from "@/lib/consent/logic";
import { writeConsents } from "@/lib/consent/store";
import { isCurrencyCode } from "@/lib/money";
import { getPackagePrice } from "@/lib/packages/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ConsentFormState } from "./form-state";

const GENERIC_ERROR = "Something went wrong. Please try again in a moment.";

export async function recordConsentsAction(
  _prev: ConsentFormState,
  formData: FormData,
): Promise<ConsentFormState> {
  const rawPackage = formData.get("package");
  const rawCurrency = formData.get("currency");
  const packageId = typeof rawPackage === "string" ? rawPackage : "";
  const currency = typeof rawCurrency === "string" ? rawCurrency : "";

  const validation = validateConsentForm(formData);
  const values = {
    payment_followup: formData.get("payment_followup") === "on",
    service_messages: formData.get("service_messages") === "on",
  };
  if (!validation.ok) return { fieldErrors: validation.fieldErrors, values };

  // The user id always comes from the session, never from form input.
  let userId: string | undefined;
  let contactId: string | undefined;
  let verified = false;
  let validPrice = false;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id;
    if (userId) {
      const { data: contact, error } = await supabase
        .from("contacts")
        .select("id, phone_verified_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      contactId = contact?.id;
      verified = Boolean(contact?.phone_verified_at);
      if (verified && isCurrencyCode(currency)) {
        validPrice = Boolean(await getPackagePrice(packageId, currency));
      }
    }
  } catch {
    return { formError: GENERIC_ERROR, values };
  }
  if (!userId) redirect("/login");
  if (!verified || !contactId) redirect("/account/phone");
  if (!validPrice) {
    return { formError: "We could not find that package in the selected currency.", values };
  }

  try {
    await writeConsents(createAdminClient(), {
      userId,
      contactId,
      packageId,
      currency,
      consents: validation.consents,
      nowIso: new Date().toISOString(),
    });
  } catch {
    return { formError: GENERIC_ERROR, values };
  }

  redirect(`/checkout/pay?${new URLSearchParams({ package: packageId, currency })}`);
}
