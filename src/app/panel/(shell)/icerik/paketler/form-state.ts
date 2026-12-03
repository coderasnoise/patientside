import type { CurrencyCode } from "@/lib/money";
import type { PackageErrors } from "@/lib/packages/validation";

export type PackageFormValues = {
  name: string;
  description: string;
  durationDays: string;
  active: boolean;
  prices: Record<CurrencyCode, string>;
};

export type PackageFormState =
  | { ok?: boolean; message?: string; error?: string; errors?: PackageErrors; values?: PackageFormValues }
  | undefined;
