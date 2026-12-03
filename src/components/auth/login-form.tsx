"use client";

import { useActionState } from "react";
import { logIn, resendConfirmation } from "@/app/auth/actions";
import { Field, FormMessage, buttonClass, secondaryButtonClass } from "./ui";

export function LoginForm({ notice, next }: { notice?: string; next?: string }) {
  const [state, action, pending] = useActionState(logIn, undefined);
  const [resendState, resendAction, resending] = useActionState(resendConfirmation, undefined);
  return (
    <div className="flex flex-col gap-4">
      {notice ? <FormMessage kind="error">{notice}</FormMessage> : null}
      <form action={action} noValidate className="flex flex-col gap-4">
        {next ? <input type="hidden" name="next" value={next} /> : null}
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
          autoComplete="current-password"
          error={state?.fieldErrors?.password}
        />
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Logging in..." : "Log in"}
        </button>
      </form>
      {state?.needsConfirmation && state.email ? (
        <form action={resendAction} className="flex flex-col gap-3">
          <input type="hidden" name="email" value={state.email} />
          <button type="submit" disabled={resending} className={secondaryButtonClass}>
            {resending ? "Sending..." : "Resend confirmation email"}
          </button>
          {resendState?.info ? <FormMessage kind="info">{resendState.info}</FormMessage> : null}
          {resendState?.formError ? (
            <FormMessage kind="error">{resendState.formError}</FormMessage>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
