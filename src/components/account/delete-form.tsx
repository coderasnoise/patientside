"use client";

import { useActionState } from "react";
import { deleteAccountAction } from "@/app/account/delete/actions";
import { Field, FormMessage, inputClass } from "@/components/auth/ui";

const dangerButtonClass =
  "inline-flex w-full items-center justify-center rounded-md bg-red-700 px-4 py-2 text-base font-medium text-white hover:bg-red-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-60";

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteAccountAction, undefined);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {state?.formError ? <FormMessage kind="error">{state.formError}</FormMessage> : null}
      <div className="flex flex-col gap-1">
        <label htmlFor="confirmation" className="text-sm font-medium text-zinc-900">
          Type DELETE to confirm
        </label>
        <input
          id="confirmation"
          name="confirmation"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          className={inputClass}
        />
      </div>
      <Field id="password" label="Current password" type="password" autoComplete="current-password" />
      <button type="submit" disabled={pending} className={dangerButtonClass}>
        {pending ? "Deleting..." : "Permanently delete my account"}
      </button>
    </form>
  );
}
