import type { FxFormErrors } from "@/lib/fx/validation";

export type FxFormState =
  | { ok?: boolean; message?: string; error?: string; errors?: FxFormErrors; values?: { rateDate: string; currency: string; rate: string } }
  | undefined;
