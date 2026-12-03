"use client";

import { useActionState } from "react";
import { saveFxRateAction } from "@/app/panel/(shell)/rakamlar/kurlar/actions";
import { PanelMessage, panelButtonClass, panelInputClass } from "./ui";

const label = "text-sm font-medium text-zinc-900 dark:text-zinc-100";
const hint = "text-sm text-zinc-700 dark:text-zinc-300";
const fieldError = "text-sm font-medium text-red-700 dark:text-red-300";

export function FxRateForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(saveFxRateAction, undefined);
  const errors = state?.errors ?? {};
  const v = state?.values;
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="fx-date" className={label}>Kur tarihi</label>
          <input id="fx-date" name="rateDate" type="date" required max={today} defaultValue={v?.rateDate ?? today}
            aria-invalid={errors.rateDate ? true : undefined} aria-describedby={errors.rateDate ? "fx-date-e" : undefined}
            className={panelInputClass} />
          {errors.rateDate ? <p id="fx-date-e" className={fieldError}>{errors.rateDate}</p> : null}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="fx-currency" className={label}>Para birimi</label>
          <select id="fx-currency" name="currency" required defaultValue={v?.currency ?? "GBP"}
            aria-invalid={errors.currency ? true : undefined} aria-describedby={errors.currency ? "fx-currency-e" : undefined}
            className={panelInputClass}>
            <option value="GBP">GBP</option>
            <option value="EUR">EUR</option>
          </select>
          {errors.currency ? <p id="fx-currency-e" className={fieldError}>{errors.currency}</p> : null}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="fx-rate" className={label}>Kur (1 birim kaç TL)</label>
          <input id="fx-rate" name="rate" inputMode="decimal" autoComplete="off" required defaultValue={v?.rate ?? ""}
            aria-invalid={errors.rate ? true : undefined} aria-describedby={`fx-rate-h${errors.rate ? " fx-rate-e" : ""}`}
            className={panelInputClass} />
          <p id="fx-rate-h" className={hint}>Örnek: 54,2210</p>
          {errors.rate ? <p id="fx-rate-e" className={fieldError}>{errors.rate}</p> : null}
        </div>
      </div>
      <button type="submit" disabled={pending} className={`${panelButtonClass} self-start`}>
        {pending ? "Kaydediliyor..." : "Kuru kaydet"}
      </button>
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}
    </form>
  );
}
