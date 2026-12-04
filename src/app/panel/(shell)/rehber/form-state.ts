import type { ArticleErrors } from "@/lib/handbook/validation";

export type ArticleFormValues = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  published: boolean;
};

export type ArticleFormState =
  | { ok?: boolean; message?: string; error?: string; errors?: ArticleErrors; values?: ArticleFormValues }
  | undefined;

export type DeleteFormState = { error?: string } | undefined;
