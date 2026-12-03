"use client";

import { useActionState } from "react";
import { logOut } from "@/app/auth/actions";
import { verifyChallengeAction } from "@/app/panel/mfa-dogrula/actions";
import { PanelField, PanelMessage, panelButtonClass, panelSecondaryButtonClass } from "./ui";

export function MfaChallengeForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(verifyChallengeAction, undefined);
  return (
    <div className="flex flex-col gap-4">
      <form action={action} noValidate className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
        <PanelField
          id="code"
          label="6 haneli kod"
          autoComplete="one-time-code"
          inputMode="numeric"
          maxLength={7}
          hint="Doğrulama uygulamanızda görünen güncel kodu girin."
          error={state?.fieldError}
        />
        <div>
          <button type="submit" disabled={pending} className={panelButtonClass}>
            {pending ? "Doğrulanıyor..." : "Doğrula"}
          </button>
        </div>
      </form>
      <form action={logOut}>
        <button type="submit" className={panelSecondaryButtonClass}>
          Çıkış yap
        </button>
      </form>
    </div>
  );
}
