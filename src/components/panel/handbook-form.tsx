"use client";

import Link from "next/link";
import { useActionState } from "react";
import { deleteArticleAction, saveArticleAction } from "@/app/panel/(shell)/rehber/actions";
import type { ArticleFormValues } from "@/app/panel/(shell)/rehber/form-state";
import { BODY_MAX, CATEGORY_MAX, SLUG_MAX, SUMMARY_MAX, TITLE_MAX } from "@/lib/handbook/validation";
import { FormattingHelp } from "./formatting-help";
import { PanelMessage, panelButtonClass, panelCardClass, panelInputClass, panelSecondaryButtonClass } from "./ui";

const label = "text-sm font-medium text-zinc-900 dark:text-zinc-100";
const hint = "text-sm text-zinc-700 dark:text-zinc-300";
const fieldError = "text-sm font-medium text-red-700 dark:text-red-300";

export function HandbookForm({
  mode,
  initial,
  categories,
  submitLabel,
}: {
  mode: "create" | "edit";
  initial: ArticleFormValues;
  categories: string[];
  submitLabel: string;
}) {
  const [state, action, pending] = useActionState(saveArticleAction, undefined);
  const v = state?.values ?? initial;
  const errors = state?.errors ?? {};
  const inv = (e?: string) => (e ? true : undefined);
  const describe = (...ids: (string | false | undefined)[]) => ids.filter(Boolean).join(" ") || undefined;
  return (
    <form action={action} noValidate className="flex max-w-3xl flex-col gap-5">
      <input type="hidden" name="mode" value={mode} />
      {mode === "edit" ? <input type="hidden" name="slug" value={initial.slug} /> : null}
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      {state?.ok && state.message ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}

      <div className="flex flex-col gap-1">
        <label htmlFor="hb-title" className={label}>Başlık</label>
        <input id="hb-title" name="title" defaultValue={v.title} maxLength={TITLE_MAX} required
          aria-invalid={inv(errors.title)} aria-describedby={describe(errors.title && "hb-title-e")}
          className={panelInputClass} />
        {errors.title ? <p id="hb-title-e" className={fieldError}>{errors.title}</p> : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="hb-category" className={label}>Bölüm</label>
          <input id="hb-category" name="category" defaultValue={v.category} maxLength={CATEGORY_MAX}
            list="hb-categories" autoComplete="off"
            aria-invalid={inv(errors.category)}
            aria-describedby={describe("hb-category-h", errors.category && "hb-category-e")}
            className={panelInputClass} />
          <datalist id="hb-categories">
            {categories.map((c) => <option key={c} value={c} />)}
          </datalist>
          <p id="hb-category-h" className={hint}>Maddeler bölümlere göre listelenir. Boş bırakılırsa &quot;Genel&quot;.</p>
          {errors.category ? <p id="hb-category-e" className={fieldError}>{errors.category}</p> : null}
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="hb-slug" className={label}>Adres</label>
          {mode === "create" ? (
            <input id="hb-slug" name="slug" defaultValue={v.slug} maxLength={SLUG_MAX} autoComplete="off"
              autoCapitalize="none" spellCheck={false}
              aria-invalid={inv(errors.slug)}
              aria-describedby={describe("hb-slug-h", errors.slug && "hb-slug-e")}
              className={panelInputClass} />
          ) : (
            <input id="hb-slug" value={initial.slug} readOnly aria-describedby="hb-slug-h" className={panelInputClass} />
          )}
          <p id="hb-slug-h" className={hint}>
            {mode === "create"
              ? "Boş bırakırsanız başlıktan üretilir. Sonradan değiştirilemez."
              : `Panel adresi: /panel/rehber/${initial.slug}. Değiştirilemez.`}
          </p>
          {errors.slug ? <p id="hb-slug-e" className={fieldError}>{errors.slug}</p> : null}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="hb-summary" className={label}>Kısa özet <span className="font-normal">(isteğe bağlı)</span></label>
        <input id="hb-summary" name="summary" defaultValue={v.summary} maxLength={SUMMARY_MAX}
          aria-invalid={inv(errors.summary)}
          aria-describedby={describe("hb-summary-h", errors.summary && "hb-summary-e")}
          className={panelInputClass} />
        <p id="hb-summary-h" className={hint}>Listede ve arama sonucunda başlığın altında görünür. Tek cümle yeterli.</p>
        {errors.summary ? <p id="hb-summary-e" className={fieldError}>{errors.summary}</p> : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="hb-body" className={label}>Metin</label>
        <textarea id="hb-body" name="body" defaultValue={v.body} rows={18} maxLength={BODY_MAX} required
          aria-invalid={inv(errors.body)}
          aria-describedby={describe("hb-body-h", errors.body && "hb-body-e")}
          className={`${panelInputClass} font-mono text-sm`} />
        <p id="hb-body-h" className={hint}>Başlık (##), madde listesi (-), kalın (**) ve bağlantı kullanılabilir.</p>
        {errors.body ? <p id="hb-body-e" className={fieldError}>{errors.body}</p> : null}
      </div>
      <FormattingHelp />

      <div className="flex flex-col gap-1">
        <label className="flex min-h-11 items-center gap-3 text-base text-zinc-900 dark:text-zinc-100">
          <input type="checkbox" name="published" defaultChecked={v.published} className="size-5 accent-gold-400" aria-describedby="hb-pub-h" />
          Ekibe açık
        </label>
        <p id="hb-pub-h" className={hint}>İşaretli değilse madde taslaktır: çalışanlar görmez, yalnızca yöneticiler görür.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={panelButtonClass}>
          {pending ? "Kaydediliyor..." : submitLabel}
        </button>
        <Link href={mode === "edit" ? `/panel/rehber/${initial.slug}` : "/panel/rehber"} className={panelSecondaryButtonClass}>
          {mode === "edit" ? "Maddeyi görüntüle" : "Vazgeç"}
        </Link>
      </div>
    </form>
  );
}

export function HandbookDeleteForm({ slug, title }: { slug: string; title: string }) {
  const [state, action, pending] = useActionState(deleteArticleAction, undefined);
  return (
    <form action={action} className={`${panelCardClass} flex max-w-3xl flex-col gap-3 border-red-700/30 dark:border-red-400/30`}>
      <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Maddeyi sil</h2>
      <p className={hint}>Silinen madde geri getirilemez. Yalnızca gizlemek için &quot;Ekibe açık&quot; işaretini kaldırın.</p>
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
      <input type="hidden" name="slug" value={slug} />
      <label className="flex min-h-11 items-center gap-3 text-sm text-zinc-900 dark:text-zinc-100">
        <input type="checkbox" name="confirm" className="size-5" />
        &quot;{title}&quot; maddesini kalıcı olarak silmek istiyorum
      </label>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 items-center justify-center self-start rounded-full border border-red-700 px-5 py-2 text-base font-semibold text-red-800 transition-colors duration-300 ease-brand hover:bg-red-50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 dark:border-red-400 dark:text-red-200 dark:hover:bg-red-400/10 dark:focus-visible:ring-offset-zinc-950"
      >
        {pending ? "Siliniyor..." : "Sil"}
      </button>
    </form>
  );
}
