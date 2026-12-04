"use client";

import { useActionState } from "react";
import { savePackageAction } from "@/app/panel/(shell)/icerik/paketler/actions";
import type { PackageFormValues } from "@/app/panel/(shell)/icerik/paketler/form-state";
import { CURRENCIES } from "@/lib/money";
import { PanelMessage, panelButtonClass, panelInputClass } from "./ui";

const label = "text-sm font-medium text-zinc-900 dark:text-zinc-100";
const hint = "text-sm text-zinc-700 dark:text-zinc-300";
const fieldError = "text-sm font-medium text-red-700 dark:text-red-300";

const CURRENCY_LABELS = { GBP: "Sterlin (GBP)", EUR: "Euro (EUR)", TRY: "Türk lirası (TRY)" } as const;

export function PackageForm({
  packageId,
  initial,
  submitLabel,
}: {
  packageId?: string;
  initial: PackageFormValues;
  submitLabel: string;
}) {
  const [state, action, pending] = useActionState(savePackageAction, undefined);
  const v = state?.values ?? initial;
  const errors = state?.errors ?? {};
  const inv = (e?: string) => (e ? true : undefined);
  return (
    <form action={action} noValidate className="flex max-w-2xl flex-col gap-5">
      {packageId ? <input type="hidden" name="id" value={packageId} /> : null}
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {errors.form ? <PanelMessage kind="error">{errors.form}</PanelMessage> : null}
      {state?.ok && state.message ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}

      <div className="flex flex-col gap-1">
        <label htmlFor="pkg-name" className={label}>Paket adı</label>
        <input id="pkg-name" name="name" defaultValue={v.name} maxLength={120} required
          aria-invalid={inv(errors.name)} aria-describedby={errors.name ? "pkg-name-e" : undefined}
          className={panelInputClass} />
        {errors.name ? <p id="pkg-name-e" className={fieldError}>{errors.name}</p> : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="pkg-description" className={label}>Açıklama (herkese açık sitede görünür)</label>
        <textarea id="pkg-description" name="description" defaultValue={v.description} rows={4} maxLength={1000}
          aria-invalid={inv(errors.description)} aria-describedby={errors.description ? "pkg-description-e" : undefined}
          className={panelInputClass} />
        {errors.description ? <p id="pkg-description-e" className={fieldError}>{errors.description}</p> : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="pkg-duration" className={label}>Süre (gün)</label>
        <input id="pkg-duration" name="durationDays" inputMode="numeric" defaultValue={v.durationDays} required
          aria-invalid={inv(errors.durationDays)}
          aria-describedby={`pkg-duration-h${errors.durationDays ? " pkg-duration-e" : ""}`}
          className={`${panelInputClass} sm:max-w-40`} />
        <p id="pkg-duration-h" className={hint}>Hizmet dönemi ödeme gününden itibaren bu kadar gün sürer.</p>
        {errors.durationDays ? <p id="pkg-duration-e" className={fieldError}>{errors.durationDays}</p> : null}
      </div>

      <fieldset className="flex flex-col gap-3 rounded-lg border border-zinc-300 p-4 dark:border-zinc-700">
        <legend className="px-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100">Fiyatlar</legend>
        <p id="pkg-price-note" className="rounded-md border border-amber-700 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-400 dark:bg-amber-400/10 dark:text-amber-100">
          Fiyat değişikliği yalnızca YENİ ödemeleri etkiler; geçmiş ödemeler ve mevcut hizmet dönemleri değişmez.
          Ödeme tutarı her zaman ödeme anında veritabanından okunur, tarayıcıdan gelen tutara güvenilmez.
        </p>
        <p className={hint}>Tutarı ana birimle yazın: 1.250,50 veya 1250.5. Boş bırakılan para biriminde paket satılmaz.</p>
        {CURRENCIES.map((c) => {
          const e = errors.prices?.[c];
          return (
            <div key={c} className="flex flex-col gap-1">
              <label htmlFor={`pkg-price-${c}`} className={label}>{CURRENCY_LABELS[c]}</label>
              <input id={`pkg-price-${c}`} name={`price-${c}`} inputMode="decimal" autoComplete="off"
                defaultValue={v.prices[c]} aria-invalid={inv(e)}
                aria-describedby={e ? `pkg-price-${c}-e` : undefined}
                className={`${panelInputClass} sm:max-w-60`} />
              {e ? <p id={`pkg-price-${c}-e`} className={fieldError}>{e}</p> : null}
            </div>
          );
        })}
      </fieldset>

      <div className="flex flex-col gap-1">
        <label className="flex min-h-11 items-center gap-3 text-base text-zinc-900 dark:text-zinc-100">
          <input type="checkbox" name="active" defaultChecked={v.active} className="size-5" aria-describedby="pkg-active-h" />
          Aktif (satışta)
        </label>
        <p id="pkg-active-h" className={hint}>
          Paketler silinmez. Satıştan kaldırmak için işareti kaldırın; eski ödemeler paketi görmeye devam eder.
        </p>
      </div>

      <button type="submit" disabled={pending} className={`${panelButtonClass} sm:self-start`}>
        {pending ? "Kaydediliyor..." : submitLabel}
      </button>
    </form>
  );
}
