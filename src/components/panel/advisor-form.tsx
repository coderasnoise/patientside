"use client";

import { useActionState } from "react";
import { changeAdvisorAction } from "@/app/panel/(shell)/hastalar/actions";
import { PanelMessage, panelInputClass, panelSecondaryButtonClass } from "./ui";

export type AdvisorOption = { userId: string; label: string };

export function AdvisorForm({
  contactId,
  periodId,
  currentAdvisorId,
  options,
}: {
  contactId: string;
  periodId: string;
  currentAdvisorId: string | null;
  options: AdvisorOption[];
}) {
  const [state, action, pending] = useActionState(changeAdvisorAction, undefined);
  const hasCurrent = currentAdvisorId !== null && options.some((o) => o.userId === currentAdvisorId);
  const selectId = `advisor-${periodId}`;
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="contactId" value={contactId} />
      <input type="hidden" name="periodId" value={periodId} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1 sm:max-w-xs">
          <label htmlFor={selectId} className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Danışmanı değiştir
          </label>
          <select id={selectId} name="advisorId" defaultValue={hasCurrent ? currentAdvisorId : ""} className={panelInputClass} required>
            {!hasCurrent ? (
              <option value="" disabled>
                Seçin
              </option>
            ) : null}
            {options.map((o) => (
              <option key={o.userId} value={o.userId}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={pending} className={panelSecondaryButtonClass}>
          {pending ? "Kaydediliyor..." : "Kaydet"}
        </button>
      </div>
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}
    </form>
  );
}
