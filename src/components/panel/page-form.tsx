"use client";

import Link from "next/link";
import { useActionState } from "react";
import { savePageAction } from "@/app/panel/(shell)/icerik/sayfalar/actions";
import type { PageFormValues } from "@/app/panel/(shell)/icerik/sayfalar/form-state";
import { FormattingHelp } from "./formatting-help";
import { PanelMessage, panelButtonClass, panelInputClass, panelSecondaryButtonClass } from "./ui";

const label = "text-sm font-medium text-zinc-900 dark:text-zinc-100";
const hint = "text-sm text-zinc-700 dark:text-zinc-300";
const fieldError = "text-sm font-medium text-red-700 dark:text-red-300";

export function PageForm({
  mode,
  initial,
  submitLabel,
}: {
  mode: "create" | "edit";
  initial: PageFormValues;
  submitLabel: string;
}) {
  const [state, action, pending] = useActionState(savePageAction, undefined);
  const v = state?.values ?? initial;
  const errors = state?.errors ?? {};
  const inv = (e?: string) => (e ? true : undefined);
  const slug = v.slug;
  return (
    <form action={action} noValidate className="flex max-w-3xl flex-col gap-5">
      <input type="hidden" name="mode" value={mode} />
      {mode === "edit" ? <input type="hidden" name="slug" value={initial.slug} /> : null}
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok && state.message ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}

      <div className="flex flex-col gap-1">
        <label htmlFor="page-slug" className={label}>Sayfa adresi</label>
        {mode === "create" ? (
          <input id="page-slug" name="slug" defaultValue={v.slug} maxLength={64} required autoComplete="off"
            autoCapitalize="none" spellCheck={false}
            aria-invalid={inv(errors.slug)}
            aria-describedby={`page-slug-h${errors.slug ? " page-slug-e" : ""}`}
            className={panelInputClass} />
        ) : (
          <input id="page-slug" value={initial.slug} readOnly aria-describedby="page-slug-h" className={panelInputClass} />
        )}
        <p id="page-slug-h" className={hint}>
          Herkese açık adres: /p/{slug || "adres"}.{" "}
          {mode === "create"
            ? "Küçük harf, rakam ve tire kullanın (örnek: gizlilik-politikasi). Sonradan değiştirilemez."
            : "Adres sonradan değiştirilemez."}
        </p>
        {errors.slug ? <p id="page-slug-e" className={fieldError}>{errors.slug}</p> : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="page-title" className={label}>Başlık</label>
        <input id="page-title" name="title" defaultValue={v.title} maxLength={200} required
          aria-invalid={inv(errors.title)} aria-describedby={errors.title ? "page-title-e" : undefined}
          className={panelInputClass} />
        {errors.title ? <p id="page-title-e" className={fieldError}>{errors.title}</p> : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="page-body" className={label}>Metin</label>
        <textarea id="page-body" name="body" defaultValue={v.body} rows={16} maxLength={50000}
          aria-invalid={inv(errors.body)}
          aria-describedby={`page-body-h${errors.body ? " page-body-e" : ""}`}
          className={`${panelInputClass} font-mono text-sm`} />
        <p id="page-body-h" className={hint}>Biçimlendirme için aşağıdaki yardıma bakın. Sayfa metni İngilizce yazılmalıdır.</p>
        {errors.body ? <p id="page-body-e" className={fieldError}>{errors.body}</p> : null}
      </div>
      <FormattingHelp />

      <div className="flex flex-col gap-1">
        <label className="flex min-h-11 items-center gap-3 text-base text-zinc-900 dark:text-zinc-100">
          <input type="checkbox" name="published" defaultChecked={v.published} className="size-5" aria-describedby="page-pub-h" />
          Yayında
        </label>
        <p id="page-pub-h" className={hint}>İşaretli değilse sayfa taslaktır: sitede görünmez, yalnızca panelde önizlenir.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={panelButtonClass}>
          {pending ? "Kaydediliyor..." : submitLabel}
        </button>
        {mode === "edit" ? (
          <Link href={`/panel/icerik/sayfalar/${initial.slug}/onizleme`} className={panelSecondaryButtonClass}>
            Önizleme
          </Link>
        ) : null}
      </div>
    </form>
  );
}
