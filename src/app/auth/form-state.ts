import type { FieldErrors } from "@/lib/auth/validation";

export type AuthFormState = {
  fieldErrors?: FieldErrors;
  formError?: string;
  info?: string;
  email?: string;
  needsConfirmation?: boolean;
} | undefined;
