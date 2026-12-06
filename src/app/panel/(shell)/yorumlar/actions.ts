"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { REVIEWS_TAG } from "@/lib/content/tags";
import { setReviewStatus } from "@/lib/reviews/data";
import { isReviewStatus, statusFromParam, statusParam } from "@/lib/reviews/moderation";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Approve, reject or take down a review. Runs with the admin's own session: RLS (reviews_update_admin) and the
// column grant allow admins to change only the status; the database records who did it and when.
export async function moderateReviewAction(formData: FormData): Promise<void> {
  await requireAdmin(); // re-checked here, never trusting the rendering page

  const id = String(formData.get("id") ?? "");
  const target = formData.get("status");
  const back = statusParam(statusFromParam(String(formData.get("durum") ?? "")));
  if (!UUID.test(id) || !isReviewStatus(target) || target === "pending") {
    redirect(`/panel/yorumlar?durum=${back}&bildirim=hata`);
  }

  let ok = false;
  try {
    ok = (await setReviewStatus(await createClient(), id, target)).ok;
  } catch {
    ok = false;
  }
  if (ok) {
    updateTag(REVIEWS_TAG); // the public site shows the change right away
    revalidatePath("/panel/yorumlar");
  }
  redirect(`/panel/yorumlar?durum=${back}&bildirim=${ok ? (target === "approved" ? "onaylandi" : "reddedildi") : "hata"}`);
}
