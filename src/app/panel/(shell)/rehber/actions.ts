"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteArticle, saveArticle } from "@/lib/handbook/data";
import { validateArticleInput } from "@/lib/handbook/validation";
import { requireAdmin } from "@/lib/staff/context";
import { STAFF_GENERIC_ERROR } from "@/lib/staff/db-errors";
import { createClient } from "@/lib/supabase/server";
import type { ArticleFormState, ArticleFormValues, DeleteFormState } from "./form-state";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

export async function saveArticleAction(_prev: ArticleFormState, formData: FormData): Promise<ArticleFormState> {
  const admin = await requireAdmin(); // re-checked here, never trusting the rendering page

  const mode = text(formData, "mode") === "create" ? "create" : "edit";
  const values: ArticleFormValues = {
    slug: text(formData, "slug"),
    title: text(formData, "title"),
    category: text(formData, "category"),
    summary: text(formData, "summary"),
    body: text(formData, "body"),
    published: formData.get("published") === "on",
  };

  const parsed = validateArticleInput({ ...values, published: values.published });
  if (!parsed.ok) return { errors: parsed.errors, values };

  let result;
  try {
    // User-session client on purpose: only admins may write handbook_articles (RLS).
    result = await saveArticle(await createClient(), mode, parsed.value, admin.userId);
  } catch {
    return { error: STAFF_GENERIC_ERROR, values };
  }
  if (!result.ok) {
    return result.field === "slug"
      ? { errors: { slug: result.error }, values: { ...values, slug: parsed.value.slug } }
      : { error: result.error, values };
  }

  const slug = parsed.value.slug;
  revalidatePath("/panel/rehber");
  revalidatePath(`/panel/rehber/${slug}`);
  if (mode === "create") redirect(`/panel/rehber/${slug}`);
  return {
    ok: true,
    message: parsed.value.published
      ? "Kaydedildi. Madde tüm ekibe açık."
      : "Kaydedildi. Madde taslak: yalnızca yöneticiler görür.",
    values: { ...values, ...parsed.value },
  };
}

export async function deleteArticleAction(_prev: DeleteFormState, formData: FormData): Promise<DeleteFormState> {
  await requireAdmin();
  if (formData.get("confirm") !== "on") return { error: "Silmek için önce onay kutusunu işaretleyin." };
  const slug = text(formData, "slug");
  let result;
  try {
    result = await deleteArticle(await createClient(), slug);
  } catch {
    return { error: STAFF_GENERIC_ERROR };
  }
  if (!result.ok) return { error: result.error };
  revalidatePath("/panel/rehber");
  redirect("/panel/rehber?bildirim=silindi");
}
