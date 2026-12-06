import { Quotes, Star } from "@phosphor-icons/react/ssr";
import { container, eyebrow } from "@/components/site/ui";
import type { PublicReview } from "@/lib/reviews/mapping";
import { getSupabasePublicEnv } from "@/lib/env";
import { getPublicReviews } from "@/lib/reviews/public";

// What our clients say: reviews an admin approved in the panel (/panel/yorumlar). Only the rating, the text and
// the short name ("Ayşe K.") ever reach this page. Large, plain text: many of our readers are older.
export function ReviewsView({ reviews }: { reviews: PublicReview[] }) {
  if (reviews.length === 0) return null;
  return (
    <section aria-labelledby="reviews-title" id="reviews" className={`${container} scroll-mt-28 py-12 sm:py-24`}>
      <div className="flex max-w-2xl flex-col gap-4">
        <p className={eyebrow}>Reviews</p>
        <h2 id="reviews-title" className="heading-5 text-balance text-blue-900 sm:heading-3">
          What our clients say
        </h2>
        <p className="body-3 text-pretty text-blue-900/70 sm:text-lg">
          Written by clients after their package ended. We read every review before it is shown here.
        </p>
      </div>
      <ul className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {reviews.map((r) => (
          <li key={r.id} className="flex">
            <figure className="flex w-full flex-col gap-5 rounded-3xl border border-blue-900/10 bg-white p-6 sm:p-8">
              <div className="flex items-center justify-between gap-4">
                <span className="flex gap-1 text-gold-500" role="img" aria-label={`${r.rating} out of 5 stars`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star
                      key={i}
                      aria-hidden
                      weight={i < r.rating ? "fill" : "regular"}
                      className={`size-6 ${i < r.rating ? "" : "text-blue-900/20"}`}
                    />
                  ))}
                </span>
                <Quotes aria-hidden weight="fill" className="size-8 text-gold-200" />
              </div>
              <blockquote className="whitespace-pre-line break-words text-lg leading-relaxed text-pretty text-blue-900 sm:text-xl">
                {r.body}
              </blockquote>
              <figcaption className="mt-auto border-t border-blue-900/10 pt-4 text-lg font-semibold text-blue-900">
                {r.displayName ?? "A client"}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}

// The home page section. Hidden when there is no approved review yet, and when the reviews cannot be loaded:
// the rest of the page must not suffer for an optional section.
export async function HomeReviews() {
  let reviews: PublicReview[] = [];
  try {
    getSupabasePublicEnv(); // throws before the cached read when the settings are missing (same as the sitemap)
    reviews = await getPublicReviews();
  } catch {
    reviews = [];
  }
  return <ReviewsView reviews={reviews} />;
}
