"use client";

import { useActionState } from "react";
import { setPasswordAction } from "@/app/panel/sifre-belirle/actions";
import { PanelField, PanelMessage, panelButtonClass } from "./ui";

export function SetPasswordForm() {
  const [state, action, pending] = useActionState(setPasswordAction, undefined);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      <PanelField
        id="password"
        label="Yeni şifre"
        type="password"
        autoComplete="new-password"
        hint="En az 10 karakter; en az bir harf ve bir rakam."
        error={state?.fieldError}
      />
      <PanelField id="confirm" label="Şifre (tekrar)" type="password" autoComplete="new-password" />
      <button type="submit" disabled={pending} className={panelButtonClass}>
        {pending ? "Kaydediliyor..." : "Şifreyi kaydet"}
      </button>
    </form>
  );
}
