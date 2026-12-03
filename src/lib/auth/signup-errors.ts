import type { AuthFormState } from "@/app/auth/form-state";

export const SIGNUP_GENERIC_ERROR =
  "We could not create your account right now. Please try again in a moment.";
export const SIGNUP_RATE_LIMITED =
  "Too many sign-up attempts. Please wait a few minutes and try again.";
export const SIGNUP_EMAIL_REJECTED =
  "We could not send a confirmation email to this address. Check it and try again.";
export const SIGNUP_WEAK_PASSWORD =
  "This password is too easy to guess. Please choose a different one.";

type SignUpError = { code?: string; status?: number } | null | undefined;

/**
 * Maps a `supabase.auth.signUp` error to form state.
 *
 * With "Confirm email" on, Supabase answers an already-registered address with a
 * normal success response, so any error here is a real failure (the account was
 * not created or the email was not sent) and is safe to show without revealing
 * whether the address is registered. Returns undefined when there is no error.
 */
export function signUpErrorState(error: SignUpError, email: string): AuthFormState {
  if (!error) return undefined;
  if (error.status === 429 || error.code?.startsWith("over_")) {
    return { formError: SIGNUP_RATE_LIMITED, email };
  }
  if (error.code === "email_address_invalid" || error.code === "email_address_not_authorized") {
    return { fieldErrors: { email: SIGNUP_EMAIL_REJECTED }, email };
  }
  if (error.code === "weak_password") {
    return { fieldErrors: { password: SIGNUP_WEAK_PASSWORD }, email };
  }
  return { formError: SIGNUP_GENERIC_ERROR, email };
}
