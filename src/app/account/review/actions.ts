"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { insertReview } from "@/lib/reviews/data";
import { reviewDbErrorMessage, validateReviewInput } from "@/lib/reviews/validation";
import { createClient } from "@/lib/supabase/server";
import type { ReviewFormState } from "./form-state";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

// The patient's review after their package ended. Written with the patient's OWN session: RLS checks that the
// period is theirs and has ended, and the database sets the contact, the short name and the 'pending' status.
export async function submitReviewAction(_prev: ReviewFormState, formData: FormData): Promise<ReviewFormState> {
  const values = { rating: text(formData, "rating"), body: text(formData, "body") };
  const parsed = validateReviewInput({ servicePeriodId: text(formData, "period"), ...values });
  if (!parsed.ok) return { errors: parsed.errors, values };

  const supabase = await createClient().catch(() => null);
  if (!supabase) return { errors: { form: reviewDbErrorMessage(undefined) }, values };
  const { data } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  if (!data.user) redirect("/login?next=/account");

  let result;
  try {
    result = await insertReview(supabase, parsed.value);
  } catch {
    result = { ok: false as const, code: undefined };
  }
  if (!result.ok) return { errors: { form: reviewDbErrorMessage(result.code) }, values };

  revalidatePath("/account");
  return { ok: true };
}
