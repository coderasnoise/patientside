import type { ReviewErrors } from "@/lib/reviews/validation";

export type ReviewFormState =
  | { ok?: boolean; errors?: ReviewErrors; values?: { rating: string; body: string } }
  | undefined;
