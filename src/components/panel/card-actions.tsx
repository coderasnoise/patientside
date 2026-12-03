"use client";

import { useActionState } from "react";
import {
  markFirstMessageSentAction,
  setPaymentDisputedAction,
} from "@/app/panel/(shell)/hastalar/actions";
import { PanelMessage, panelButtonClass, panelSecondaryButtonClass } from "./ui";

export function FirstMessageButton({ contactId, periodId }: { contactId: string; periodId: string }) {
  const [state, action, pending] = useActionState(markFirstMessageSentAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="contactId" value={contactId} />
      <input type="hidden" name="periodId" value={periodId} />
      <button type="submit" disabled={pending} className={`${panelButtonClass} self-start`}>
        {pending ? "Kaydediliyor..." : "İlk mesaj gönderildi olarak işaretle"}
      </button>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        Şimdilik elle işaretlenir. Şablon mesaj gönderildiğinde (görev 3.10) bu otomatik yapılacak.
      </p>
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}
    </form>
  );
}

export function DisputeToggle({
  contactId,
  paymentId,
  disputed,
}: {
  contactId: string;
  paymentId: string;
  disputed: boolean;
}) {
  const [state, action, pending] = useActionState(setPaymentDisputedAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="contactId" value={contactId} />
      <input type="hidden" name="paymentId" value={paymentId} />
      <input type="hidden" name="disputed" value={disputed ? "false" : "true"} />
      <button type="submit" disabled={pending} className={`${panelSecondaryButtonClass} self-start`}>
        {pending ? "Kaydediliyor..." : disputed ? "İtirazı kaldır" : "İtiraz var"}
      </button>
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}
    </form>
  );
}
