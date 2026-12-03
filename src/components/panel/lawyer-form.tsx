"use client";

import { useActionState } from "react";
import { deleteLawyerAction, saveLawyerAction } from "@/app/panel/(shell)/hastalar/actions";
import { PanelMessage, panelButtonClass, panelInputClass, panelSecondaryButtonClass } from "./ui";

export type LawyerDefaults = {
  lawyerId?: string;
  name: string;
  contact: string;
  date: string; // YYYY-MM-DD
  cost: string; // TRY, e.g. '1250,50'
};

const label = "text-sm font-medium text-zinc-900 dark:text-zinc-100";
const hint = "text-sm text-zinc-700 dark:text-zinc-300";
const fieldError = "text-sm font-medium text-red-700 dark:text-red-300";

export function LawyerForm({
  contactId,
  periodId,
  defaults,
  submitLabel,
}: {
  contactId: string;
  periodId: string;
  defaults: LawyerDefaults;
  submitLabel: string;
}) {
  const [state, action, pending] = useActionState(saveLawyerAction, undefined);
  const errors = state?.errors ?? {};
  const p = `law-${defaults.lawyerId ?? `new-${periodId}`}`;
  const inv = (e?: string) => (e ? true : undefined);
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <input type="hidden" name="contactId" value={contactId} />
      <input type="hidden" name="periodId" value={periodId} />
      {defaults.lawyerId ? <input type="hidden" name="lawyerId" value={defaults.lawyerId} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${p}-name`} className={label}>Avukat adı</label>
          <input id={`${p}-name`} name="lawyerName" defaultValue={defaults.name} maxLength={100} required
            aria-invalid={inv(errors.lawyerName)} aria-describedby={errors.lawyerName ? `${p}-name-e` : undefined}
            className={panelInputClass} />
          {errors.lawyerName ? <p id={`${p}-name-e`} className={fieldError}>{errors.lawyerName}</p> : null}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${p}-contact`} className={label}>İletişim (telefon veya e-posta)</label>
          <input id={`${p}-contact`} name="lawyerContact" defaultValue={defaults.contact} maxLength={200}
            aria-invalid={inv(errors.lawyerContact)} aria-describedby={errors.lawyerContact ? `${p}-contact-e` : undefined}
            className={panelInputClass} />
          {errors.lawyerContact ? <p id={`${p}-contact-e`} className={fieldError}>{errors.lawyerContact}</p> : null}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${p}-date`} className={label}>Atama tarihi</label>
          <input id={`${p}-date`} name="assignedDate" type="date" defaultValue={defaults.date} required
            aria-invalid={inv(errors.assignedDate)} aria-describedby={errors.assignedDate ? `${p}-date-e` : undefined}
            className={panelInputClass} />
          {errors.assignedDate ? <p id={`${p}-date-e`} className={fieldError}>{errors.assignedDate}</p> : null}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${p}-cost`} className={label}>Maliyet (TL)</label>
          <input id={`${p}-cost`} name="cost" inputMode="decimal" defaultValue={defaults.cost} required
            aria-invalid={inv(errors.cost)} aria-describedby={`${p}-cost-h${errors.cost ? ` ${p}-cost-e` : ""}`}
            className={panelInputClass} />
          <p id={`${p}-cost-h`} className={hint}>Avukat maliyeti her zaman TL olarak girilir. Örnek: 1.250,50</p>
          {errors.cost ? <p id={`${p}-cost-e`} className={fieldError}>{errors.cost}</p> : null}
        </div>
      </div>
      <button type="submit" disabled={pending} className={`${panelButtonClass} self-start`}>
        {pending ? "Kaydediliyor..." : submitLabel}
      </button>
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}
    </form>
  );
}

export function DeleteLawyerButton({ contactId, lawyerId }: { contactId: string; lawyerId: string }) {
  const [state, action, pending] = useActionState(deleteLawyerAction, undefined);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("Bu avukat kaydı silinsin mi?")) e.preventDefault();
      }}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="contactId" value={contactId} />
      <input type="hidden" name="lawyerId" value={lawyerId} />
      <button type="submit" disabled={pending} className={`${panelSecondaryButtonClass} self-start`}>
        {pending ? "Siliniyor..." : "Avukat kaydını sil"}
      </button>
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}
    </form>
  );
}
