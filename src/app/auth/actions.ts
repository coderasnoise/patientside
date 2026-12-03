"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isActiveStaffUser } from "@/lib/staff/context";
import { safeNextPath } from "@/lib/auth/redirect";
import { signUpErrorState } from "@/lib/auth/signup-errors";
import { validateLogIn, validateSignUp, validateEmail } from "@/lib/auth/validation";
import type { AuthFormState } from "@/app/auth/form-state";

const GENERIC_ERROR = "Something went wrong. Please try again in a moment.";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

async function getOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function signUp(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = text(formData, "email").trim();
  const password = text(formData, "password");
  const fieldErrors = validateSignUp(email, password);
  if (fieldErrors.email || fieldErrors.password) return { fieldErrors, email };

  try {
    const supabase = await createClient();
    const origin = await getOrigin();
    // With "Confirm email" on, Supabase returns success for already-registered
    // addresses, so we never reveal whether an email is registered. An error
    // means the account was not created or the email could not be sent, and
    // must not be hidden behind the "check your email" page.
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${origin}/auth/confirm` },
    });
    const failed = signUpErrorState(error, email);
    if (failed) return failed;
  } catch {
    return { formError: GENERIC_ERROR, email };
  }
  redirect(`/signup/check-email?email=${encodeURIComponent(email)}`);
}

export async function logIn(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = text(formData, "email").trim();
  const password = text(formData, "password");
  const fieldErrors = validateLogIn(email, password);
  if (fieldErrors.email || fieldErrors.password) return { fieldErrors, email };

  const requestedNext = text(formData, "next");
  let landing = safeNextPath(requestedNext);
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error && requestedNext === "" && data.user) {
      // No explicit destination: staff land on the panel, everyone else on /account.
      try {
        if (await isActiveStaffUser(supabase, data.user.id)) landing = "/panel";
      } catch {
        // Keep the default landing page.
      }
    }
    if (error) {
      if (error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message)) {
        return {
          email,
          needsConfirmation: true,
          formError:
            "Your email address is not confirmed yet. Open the confirmation email we sent you, or request a new one below.",
        };
      }
      if (error.status !== undefined && error.status >= 500) {
        return { formError: GENERIC_ERROR, email };
      }
      return { formError: "Incorrect email or password.", email };
    }
  } catch {
    return { formError: GENERIC_ERROR, email };
  }
  redirect(landing);
}

export async function resendConfirmation(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = text(formData, "email").trim();
  const emailError = validateEmail(email);
  if (emailError) return { fieldErrors: { email: emailError }, email };

  try {
    const supabase = await createClient();
    const origin = await getOrigin();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${origin}/auth/confirm` },
    });
    if (error && error.status === 429) {
      return {
        email,
        formError: "Too many requests. Please wait a few minutes before asking for another email.",
      };
    }
  } catch {
    return { formError: GENERIC_ERROR, email };
  }
  // Same answer whether or not the address exists.
  return {
    email,
    info: "If this address has an account waiting for confirmation, we have sent a new email.",
  };
}

export async function logOut(): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Fall through to the login page either way.
  }
  redirect("/login");
}
