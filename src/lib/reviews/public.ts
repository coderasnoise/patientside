import { cacheLife, cacheTag } from "next/cache";
import { REVIEWS_TAG } from "@/lib/content/tags";
import { createAnonClient } from "@/lib/supabase/anon";
import { mapPublicReviews, type PublicReview } from "./mapping";

export type { PublicReview };

export const HOME_REVIEW_LIMIT = 6;

// Approved reviews for the public site, read with the anonymous key through public_reviews() (the table itself is
// closed to anon), and cached until an admin approves or rejects one (updateTag(REVIEWS_TAG) in the panel action).
// The function returns only the rating, the text and the short name ("Ayşe K.").
// Unlike the other cached reads this one does NOT throw: the home page is prerendered at build time, and a failed
// read inside 'use cache' fails the whole build (for example before the reviews migration is applied). An error
// gives an empty list kept for one minute only, so the optional section is hidden briefly instead.
export async function getPublicReviews(limit = HOME_REVIEW_LIMIT): Promise<PublicReview[]> {
  "use cache";
  cacheTag(REVIEWS_TAG);

  const supabase = createAnonClient();
  const { data, error } = await supabase.rpc("public_reviews", { p_limit: limit });
  if (error) {
    cacheLife({ stale: 30, revalidate: 60, expire: 300 });
    console.error(`public reviews query failed: ${error.code ?? "unknown"}`);
    return [];
  }
  cacheLife({ stale: 30, revalidate: 3600, expire: 86400 });
  return mapPublicReviews(data);
}
