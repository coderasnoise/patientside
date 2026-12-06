"use client";

import { useActionState } from "react";
import { Star } from "@phosphor-icons/react/ssr";
import { submitReviewAction } from "@/app/account/review/actions";
import { buttonClass, FormMessage } from "@/components/auth/ui";
import { RATING_LABELS, REVIEW_BODY_MAX } from "@/lib/reviews/validation";

// Large, plain form for the review after the package ended. Many of our clients are older, so: big text,
// big tap targets, the stars spelled out in words, and one thing to do at a time.
export function ReviewForm({ periodId }: { periodId: string }) {
  const [state, action, pending] = useActionState(submitReviewAction, undefined);

  if (state?.ok) {
    return (
      <div role="status" className="rounded-2xl border border-emerald-700/20 bg-emerald-50 p-5 text-lg text-emerald-900">
        Thank you for your review. We will read it before it appears on our website.
      </div>
    );
  }

  const errors = state?.errors ?? {};
  const values = state?.values;
  return (
    <form action={action} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="period" value={periodId} />
      {errors.form ? <FormMessage kind="error">{errors.form}</FormMessage> : null}

      <fieldset
        className="flex flex-col gap-3"
        aria-describedby={errors.rating ? "rating-error" : undefined}
        aria-invalid={errors.rating ? true : undefined}
      >
        <legend className="mb-3 text-lg font-semibold text-blue-900">How happy were you with our service?</legend>
        <div className="grid gap-3 sm:grid-cols-5">
          {[5, 4, 3, 2, 1].map((n) => (
            <label
              key={n}
              className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 border-blue-900/15 bg-white px-4 py-3 text-lg text-blue-900 transition-colors duration-300 ease-brand hover:border-blue-900/40 has-[:checked]:border-blue-700 has-[:checked]:bg-blue-50 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-gold-400 sm:flex-col sm:justify-center sm:gap-2 sm:text-center"
            >
              <input
                type="radio"
                name="rating"
                value={String(n)}
                defaultChecked={values?.rating === String(n)}
                className="size-6 shrink-0 accent-blue-700 sm:sr-only"
              />
              <span aria-hidden className="flex gap-0.5 text-gold-500">
                {Array.from({ length: 5 }, (_, i) => (
                  <Star key={i} weight={i < n ? "fill" : "regular"} className={`size-5 ${i < n ? "" : "text-blue-900/25"}`} />
                ))}
              </span>
              <span className="font-semibold">
                {RATING_LABELS[n]}
                <span className="sr-only">, {n} out of 5 stars</span>
              </span>
            </label>
          ))}
        </div>
        {errors.rating ? (
          <p id="rating-error" className="text-base font-medium text-red-700">
            {errors.rating}
          </p>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor="review-body" className="text-lg font-semibold text-blue-900">
          Tell others about your experience
        </label>
        <p id="review-body-hint" className="text-base text-blue-900/75">
          A few sentences are enough. Up to {REVIEW_BODY_MAX} characters. Please do not include phone numbers or
          other private details.
        </p>
        <textarea
          id="review-body"
          name="body"
          rows={5}
          maxLength={REVIEW_BODY_MAX}
          required
          defaultValue={values?.body}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby={["review-body-hint", errors.body ? "review-body-error" : null].filter(Boolean).join(" ")}
          className="block w-full rounded-2xl border-2 border-blue-900/20 bg-white px-4 py-3 text-lg leading-relaxed text-blue-900 placeholder:text-blue-900/40 transition-colors duration-300 ease-brand hover:border-blue-900/40 focus:border-blue-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-900/10 aria-[invalid=true]:border-red-700"
        />
        {errors.body ? (
          <p id="review-body-error" className="text-base font-medium text-red-700">
            {errors.body}
          </p>
        ) : null}
      </div>

      <p className="text-base text-blue-900/75">
        Only your first name and the first letter of your surname are shown with your review, for example
        &ldquo;Ayşe K.&rdquo;. We never show your full name or phone number.
      </p>

      <button type="submit" disabled={pending} className={`${buttonClass} min-h-14 text-lg sm:w-auto sm:self-start`}>
        {pending ? "Sending..." : "Send my review"}
      </button>
    </form>
  );
}
