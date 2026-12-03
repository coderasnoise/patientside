"use server";

import { revalidatePath } from "next/cache";
import { validateFxInput } from "@/lib/fx/validation";
import { currentTimeMs } from "@/lib/sla/now";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";
import type { FxFormState } from "./form-state";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

export async function saveFxRateAction(_prev: FxFormState, formData: FormData): Promise<FxFormState> {
  await requireAdmin(); // re-checked here: an action never trusts the page that rendered it
  const values = { rateDate: text(formData, "rateDate"), currency: text(formData, "currency"), rate: text(formData, "rate") };
  const parsed = validateFxInput(values, currentTimeMs());
  if (!parsed.ok) return { errors: parsed.errors, values };

  // User-session client on purpose: the admin-only RLS policies (source = 'manual') apply to the signed-in user.
  const supabase = await createClient();
  const { error } = await supabase.from("fx_rates").upsert(
    {
      rate_date: parsed.value.rateDate,
      currency: parsed.value.currency,
      try_per_unit: parsed.value.rate,
      source: "manual",
    },
    { onConflict: "rate_date,currency" },
  );
  if (error) return { error: "Kur kaydedilemedi. Biraz sonra tekrar deneyin.", values };

  revalidatePath("/panel/rakamlar");
  revalidatePath("/panel/rakamlar/kurlar");
  return { ok: true, message: "Kur kaydedildi.", values: { rateDate: values.rateDate, currency: values.currency, rate: "" } };
}
