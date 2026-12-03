"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { savePage } from "@/lib/content/admin";
import { PAGES_TAG, pageTag } from "@/lib/content/tags";
import { validatePageInput } from "@/lib/content/validation";
import { requireAdmin } from "@/lib/staff/context";
import { STAFF_GENERIC_ERROR } from "@/lib/staff/db-errors";
import { createClient } from "@/lib/supabase/server";
import type { PageFormState, PageFormValues } from "./form-state";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

export async function savePageAction(
  _prev: PageFormState,
  formData: FormData,
): Promise<PageFormState> {
  const admin = await requireAdmin(); // re-checked here, never trusting the rendering page

  const mode = text(formData, "mode") === "create" ? "create" : "edit";
  const values: PageFormValues = {
    slug: text(formData, "slug"),
    title: text(formData, "title"),
    body: text(formData, "body"),
    published: formData.get("published") === "on",
  };

  const parsed = validatePageInput(
    { ...values, published: values.published ? "on" : null },
    { requireSlug: true },
  );
  if (!parsed.ok) return { errors: parsed.errors, values };

  let result;
  try {
    // User-session client on purpose: only admins may write site_pages (RLS).
    const supabase = await createClient();
    result = await savePage(supabase, mode, parsed.value, admin.userId);
  } catch {
    return { error: STAFF_GENERIC_ERROR, values };
  }
  if (!result.ok) {
    return result.field === "slug"
      ? { errors: { slug: result.error }, values }
      : { error: result.error, values };
  }

  // Expire the cached public page (and its list tag) so visitors see the change, or the unpublishing, at once.
  const slug = parsed.value.slug;
  updateTag(pageTag(slug));
  updateTag(PAGES_TAG);
  revalidatePath(`/p/${slug}`);
  revalidatePath("/panel/icerik/sayfalar");
  if (mode === "create") redirect("/panel/icerik/sayfalar");
  return {
    ok: true,
    message: parsed.value.published
      ? "Kaydedildi. Sayfa herkese açık sitede yayında."
      : "Kaydedildi. Sayfa yayında değil (taslak).",
    values,
  };
}
