// Review input checks, shared by the patient form (server action) and its tests. The database enforces the same
// limits (supabase/migrations/20260101002100_reviews.sql); these give the patient a plain message first.

export const REVIEW_BODY_MAX = 600;

export const RATING_LABELS: Record<number, string> = {
  5: "Excellent",
  4: "Good",
  3: "Okay",
  2: "Poor",
  1: "Very poor",
};

export type ReviewInput = { servicePeriodId: string; rating: number; body: string };
export type ReviewErrors = Partial<Record<"rating" | "body" | "form", string>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateReviewInput(raw: {
  servicePeriodId: unknown;
  rating: unknown;
  body: unknown;
}): { ok: true; value: ReviewInput } | { ok: false; errors: ReviewErrors } {
  const errors: ReviewErrors = {};
  const periodId = typeof raw.servicePeriodId === "string" ? raw.servicePeriodId.trim() : "";
  const ratingText = typeof raw.rating === "string" ? raw.rating.trim() : "";
  const rating = /^[1-5]$/.test(ratingText) ? Number(ratingText) : NaN;
  // Normalise line endings so the length matches what the database counts.
  const body = typeof raw.body === "string" ? raw.body.replace(/\r\n?/g, "\n").trim() : "";

  if (!UUID.test(periodId)) errors.form = "Something went wrong. Please reload the page and try again.";
  if (!Number.isInteger(rating)) errors.rating = "Please choose how many stars you give us.";
  if (body.length === 0) errors.body = "Please write a few words about your experience.";
  else if ([...body].length > REVIEW_BODY_MAX)
    errors.body = `Please keep it to ${REVIEW_BODY_MAX} characters or fewer.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { servicePeriodId: periodId.toLowerCase(), rating, body } };
}

// Turns a database error from the insert into a message for the patient.
export function reviewDbErrorMessage(code: string | undefined): string {
  if (code === "23505") return "You have already shared a review for this package. Thank you!";
  if (code === "42501") return "You can share a review once your package has ended.";
  return "Something went wrong. Please try again in a moment.";
}
