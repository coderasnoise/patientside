"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSiteUrl } from "@/lib/env";
import { isCurrencyCode } from "@/lib/money";
import { getPackagePrice } from "@/lib/packages/queries";
import { iyzicoPost } from "@/lib/payments/iyzico/client";
import { buildInitializeBody, INITIALIZE_PATH, pickClientIp } from "@/lib/payments/iyzico/request";
import { parseInitializeResponse } from "@/lib/payments/iyzico/response";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type PayState = { error: string } | undefined;

const GENERIC = "We could not start the payment. Please try again in a moment.";

export async function startPaymentAction(_prev: PayState, formData: FormData): Promise<PayState> {
  const rawPackage = formData.get("package");
  const rawCurrency = formData.get("currency");
  const packageId = typeof rawPackage === "string" ? rawPackage : "";
  const currency = typeof rawCurrency === "string" ? rawCurrency : "";
  if (!isCurrencyCode(currency)) return { error: GENERIC };

  let userId: string | undefined;
  let contact: { id: string; phone_e164: string | null; phone_verified_at: string | null; full_name: string | null; email: string | null } | null = null;
  let email: string | undefined;
  let price: Awaited<ReturnType<typeof getPackagePrice>> = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id;
    email = data.user?.email ?? undefined;
    if (userId) {
      const { data: c, error } = await supabase
        .from("contacts")
        .select("id, phone_e164, phone_verified_at, full_name, email")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      contact = c;
      // The amount comes ONLY from the database.
      price = await getPackagePrice(packageId, currency);
    }
  } catch {
    return { error: GENERIC };
  }
  if (!userId) redirect("/login");
  if (!contact || !contact.phone_verified_at || !contact.phone_e164) redirect("/account/phone");
  if (!price) return { error: "We could not find that package in the selected currency." };

  const admin = createAdminClient();
  const { data: row, error: insertError } = await admin
    .from("payments")
    .insert({
      contact_id: contact.id,
      package_id: price.packageId,
      currency: price.currency,
      amount_minor: price.amountMinor,
      status: "pending",
    })
    .select("id")
    .single();
  if (insertError || !row) return { error: GENERIC };
  const paymentId: string = row.id;

  const fail = async (reason: string): Promise<PayState> => {
    await admin.from("payments").update({ status: "failed", failure_reason: reason }).eq("id", paymentId).eq("status", "pending");
    return { error: GENERIC };
  };

  let token: string;
  let pageUrl: string | undefined;
  try {
    const h = await headers();
    const body = buildInitializeBody({
      paymentId,
      userId,
      packageId: price.packageId,
      packageName: price.name,
      amountMinor: price.amountMinor,
      currency: price.currency,
      callbackUrl: `${getSiteUrl()}/api/payments/iyzico/callback`,
      email: email ?? contact.email ?? "no-email@invalid.example",
      fullName: contact.full_name,
      phoneE164: contact.phone_e164,
      ip: pickClientIp(h.get("x-forwarded-for")),
    });
    const parsed = parseInitializeResponse(await iyzicoPost(INITIALIZE_PATH, body));
    if (!parsed.ok) return await fail(parsed.reason);
    token = parsed.token;
    pageUrl = parsed.paymentPageUrl;
  } catch {
    return await fail("initialize_error");
  }

  // We deliberately do not inject checkoutFormContent (provider HTML/script); see docs/payments.md.
  if (!pageUrl) return await fail("no_payment_page_url");

  const { error: saveError } = await admin
    .from("payments")
    .update({ provider_token: token, provider_conversation_id: paymentId })
    .eq("id", paymentId)
    .eq("status", "pending");
  if (saveError) return await fail("token_save_error");

  redirect(pageUrl);
}
