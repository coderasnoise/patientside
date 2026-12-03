"use client";

import { useActionState } from "react";
import { addStaffAction } from "@/app/panel/(shell)/ekip/actions";
import {
  PanelField,
  PanelMessage,
  panelButtonClass,
  panelInputClass,
} from "./ui";

export function AddStaffForm() {
  const [state, action, pending] = useActionState(addStaffAction, undefined);
  const errors = state?.fieldErrors;
  const roleError = errors?.role;
  // A fresh key after a success resets the uncontrolled inputs.
  const formKey = state?.ok ? "done" : "form";
  return (
    <form key={formKey} action={action} noValidate className="flex flex-col gap-4">
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok && state.message ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}
      <PanelField
        id="fullName"
        label="Ad soyad"
        autoComplete="off"
        defaultValue={state?.values?.fullName}
        error={errors?.fullName}
        maxLength={100}
      />
      <PanelField
        id="email"
        label="E-posta"
        type="email"
        autoComplete="off"
        defaultValue={state?.values?.email}
        error={errors?.email}
        hint="Davet bu adrese gönderilir."
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="role" className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
          Rol
        </label>
        <select
          id="role"
          name="role"
          defaultValue={state?.values?.role || "employee"}
          aria-invalid={roleError ? true : undefined}
          aria-describedby={roleError ? "role-error" : undefined}
          className={panelInputClass}
        >
          <option value="employee">Çalışan</option>
          <option value="admin">Yönetici</option>
        </select>
        {roleError ? (
          <p id="role-error" className="text-sm font-medium text-red-700 dark:text-red-300">
            {roleError}
          </p>
        ) : null}
      </div>
      <button type="submit" disabled={pending} className={`${panelButtonClass} sm:self-start`}>
        {pending ? "Gönderiliyor..." : "Davet gönder"}
      </button>
    </form>
  );
}
