"use client";

import { useActionState } from "react";
import { signUp } from "@/app/auth/actions";
import { Field, FormMessage, buttonClass } from "./ui";

export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, undefined);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {state?.formError ? <FormMessage kind="error">{state.formError}</FormMessage> : null}
      <Field
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        defaultValue={state?.email}
        error={state?.fieldErrors?.email}
      />
      <Field
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="At least 10 characters, with at least one letter and one digit."
        error={state?.fieldErrors?.password}
      />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Creating account..." : "Create account"}
      </button>
    </form>
  );
}
