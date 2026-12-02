"use client";

import { useActionState } from "react";
import { requestPhoneCodeAction } from "@/app/account/phone/actions";
import { Field, FormMessage, buttonClass } from "@/components/auth/ui";

export function PhoneForm() {
  const [state, action, pending] = useActionState(requestPhoneCodeAction, undefined);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {state?.formError ? <FormMessage kind="error">{state.formError}</FormMessage> : null}
      <Field
        id="phone"
        label="WhatsApp phone number"
        type="tel"
        autoComplete="tel"
        defaultValue={state?.phone}
        error={state?.fieldError}
        hint="Include the country code, for example +44 7400 123456."
      />
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Sending..." : "Send code on WhatsApp"}
      </button>
    </form>
  );
}
