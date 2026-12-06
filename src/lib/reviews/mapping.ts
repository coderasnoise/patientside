export type PublicReview = { id: string; rating: number; body: string; displayName: string | null; approvedAt: string | null };

// Rows of public_reviews() to what the site shows. Drops anything malformed instead of rendering it.
export function mapPublicReviews(data: unknown): PublicReview[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((r: Record<string, unknown>) => {
    const rating = Number(r.rating);
    const body = typeof r.body === "string" ? r.body.trim() : "";
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !body || typeof r.id !== "string") return [];
    return [
      {
        id: r.id,
        rating,
        body,
        displayName: typeof r.display_name === "string" && r.display_name.trim() ? r.display_name.trim() : null,
        approvedAt: typeof r.approved_at === "string" ? r.approved_at : null,
      },
    ];
  });
}
