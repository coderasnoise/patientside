// Which service period the patient may review now, and how their own reviews are described to them. Pure, so it
// is unit tested. The database decides for real (RLS policy reviews_insert_own_ended); this only picks what the
// account screen offers.

export type ReviewablePeriod = { id: string; packageName: string | null; endsAt: string; status: string };
export type OwnReview = {
  id: string;
  servicePeriodId: string;
  rating: number;
  body: string;
  status: string; // 'pending' | 'approved' | 'rejected'
  createdAt: string;
};

const ms = (iso: string) => new Date(iso).getTime();

// A period has ended when the daily job marked it completed, or its end date has passed (the job may not have
// run yet). Same rule as the policy.
export function hasEnded(p: ReviewablePeriod, now: number): boolean {
  if (p.status === "completed") return true;
  const end = ms(p.endsAt);
  return Number.isFinite(end) && end <= now;
}

// The most recently ended period without a review, or null. One form at a time keeps the screen simple.
export function pickPeriodToReview(
  periods: readonly ReviewablePeriod[],
  reviews: readonly OwnReview[],
  now: number,
): ReviewablePeriod | null {
  const reviewed = new Set(reviews.map((r) => r.servicePeriodId));
  const open = periods
    .filter((p) => hasEnded(p, now) && !reviewed.has(p.id))
    .sort((a, b) => (ms(b.endsAt) || 0) - (ms(a.endsAt) || 0));
  return open[0] ?? null;
}

export function ownReviewStatusText(status: string): string {
  switch (status) {
    case "approved":
      return "Published on our website. Thank you!";
    case "rejected":
      return "Thank you. We read it, but it is not shown on our website.";
    default:
      return "Thank you. We will read it before it appears on our website.";
  }
}

// Newest first.
export function sortReviewsNewestFirst<T extends { createdAt: string }>(reviews: readonly T[]): T[] {
  return [...reviews].sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
}
