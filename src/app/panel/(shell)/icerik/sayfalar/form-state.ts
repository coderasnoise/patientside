import type { PageErrors } from "@/lib/content/validation";

export type PageFormValues = { slug: string; title: string; body: string; published: boolean };

export type PageFormState =
  | { ok?: boolean; message?: string; error?: string; errors?: PageErrors; values?: PageFormValues }
  | undefined;
