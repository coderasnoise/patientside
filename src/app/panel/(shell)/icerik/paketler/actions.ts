"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { PACKAGES_TAG } from "@/lib/content/tags";
import { CURRENCIES } from "@/lib/money";
import { savePackage } from "@/lib/packages/admin";
import { validatePackageInput } from "@/lib/packages/validation";
import { requireAdmin } from "@/lib/staff/context";
import { STAFF_GENERIC_ERROR } from "@/lib/staff/db-errors";
import { createClient } from "@/lib/supabase/server";
import type { PackageFormState, PackageFormValues } from "./form-state";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

export async function savePackageAction(
  _prev: PackageFormState,
  formData: FormData,
): Promise<PackageFormState> {
  await requireAdmin(); // re-checked here: an action must never trust the page that rendered it

  const idText = text(formData, "id");
  const id = idText === "" ? null : idText;
  const values: PackageFormValues = {
    name: text(formData, "name"),
    description: text(formData, "description"),
    durationDays: text(formData, "durationDays"),
    active: formData.get("active") === "on",
    prices: Object.fromEntries(CURRENCIES.map((c) => [c, text(formData, `price-${c}`)])) as PackageFormValues["prices"],
  };

  const parsed = validatePackageInput({ ...values, active: values.active ? "on" : null });
  if (!parsed.ok) return { errors: parsed.errors, values };

  let result;
  try {
    // User-session client on purpose: the admin-only RLS policies apply to the signed-in user.
    const supabase = await createClient();
    result = await savePackage(supabase, id, parsed.value);
  } catch {
    return { error: STAFF_GENERIC_ERROR, values };
  }
  if (!result.ok) return { error: result.error, values };

  // The public catalogue is cached with this tag; expire it so /packages shows the change at once.
  updateTag(PACKAGES_TAG);
  revalidatePath("/packages");
  revalidatePath("/panel/icerik/paketler");
  if (id === null) redirect("/panel/icerik/paketler");
  return { ok: true, message: "Kaydedildi. Değişiklik herkese açık sitede hemen görünür.", values };
}
