"use client";

import { useActionState, useId, useState } from "react";
import {
  approveSummaryAction,
  createDraftAction,
  deleteSummaryAction,
  saveSummaryAction,
} from "@/app/panel/(shell)/hastalar/[id]/avukat-ozeti/actions";
import { PanelMessage, panelButtonClass, panelInputClass, panelSecondaryButtonClass } from "./ui";

const label = "text-sm font-medium text-zinc-900 dark:text-zinc-100";
const hint = "text-sm text-zinc-700 dark:text-zinc-300";
const textareaClass = `${panelInputClass} min-h-64 font-[inherit] leading-relaxed`;

export function DraftForm({
  contactId,
  periodId,
  maxLength,
}: {
  contactId: string;
  periodId: string;
  maxLength: number;
}) {
  const [state, action, pending] = useActionState(createDraftAction, undefined);
  const id = useId();
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <input type="hidden" name="contactId" value={contactId} />
      <input type="hidden" name="periodId" value={periodId} />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-t`} className={label}>Sohbet metni</label>
        <p id={`${id}-h`} className={hint}>
          WhatsApp sohbetini kopyalayıp buraya yapıştırın. Metin taslak için yapay zekâya (Anthropic) gönderilir ve
          panelde saklanmaz. Kart numarası veya şifre gibi gereksiz bilgileri silin.
        </p>
        <textarea
          id={`${id}-t`}
          name="transcript"
          // Keeps the pasted text after an error (React resets the form after an action).
          key={state?.ok ? "sent" : "editing"}
          defaultValue={state?.ok ? "" : (state?.transcript ?? "")}
          maxLength={maxLength}
          required
          rows={10}
          aria-describedby={`${id}-h`}
          aria-invalid={state?.error ? true : undefined}
          className={textareaClass}
        />
      </div>
      <button type="submit" disabled={pending} className={`${panelButtonClass} self-start`}>
        {pending ? "Taslak hazırlanıyor (1 dakikaya kadar sürebilir)..." : "Taslak oluştur"}
      </button>
      <div aria-live="polite">
        {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
        {state?.ok ? <PanelMessage kind="success">{state.message}</PanelMessage> : null}
      </div>
    </form>
  );
}

export function SummaryEditor({
  contactId,
  summaryId,
  body,
  aiDraft,
  approved,
  sent,
  maxLength,
}: {
  contactId: string;
  summaryId: string;
  body: string;
  aiDraft: string;
  approved: boolean;
  sent: boolean;
  maxLength: number;
}) {
  const [saveState, saveAction, saving] = useActionState(saveSummaryAction, undefined);
  const [approveState, approveAction, approving] = useActionState(approveSummaryAction, undefined);
  const [text, setText] = useState(body);
  const [copied, setCopied] = useState(false);
  const id = useId();
  const dirty = text !== body;
  const untouched = text.trim() === aiDraft.trim();
  const pending = saving || approving;
  const canSend = approved && !dirty;

  async function copy() {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <form className="flex flex-col gap-3" noValidate>
      <input type="hidden" name="contactId" value={contactId} />
      <input type="hidden" name="summaryId" value={summaryId} />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-b`} className={label}>Avukata gidecek metin</label>
        <textarea
          id={`${id}-b`}
          name="body"
          value={text}
          onChange={(e) => setText(e.target.value)}
          readOnly={sent}
          maxLength={maxLength}
          rows={18}
          className={textareaClass}
        />
        <p className={hint}>
          {text.length.toLocaleString("tr-TR")} / {maxLength.toLocaleString("tr-TR")} karakter
          {dirty ? " · Kaydedilmemiş değişiklik var" : ""}
        </p>
      </div>

      {!sent ? (
        <>
          <div className="flex flex-wrap gap-2">
            <button type="submit" formAction={saveAction} disabled={pending || !dirty} className={panelSecondaryButtonClass}>
              {saving ? "Kaydediliyor..." : "Kaydet"}
            </button>
          </div>

          {!approved || dirty ? (
            <fieldset className="flex flex-col gap-3 rounded-xl border border-gold-500/40 bg-gold-50 p-3 dark:border-gold-400/30 dark:bg-gold-400/5">
              <legend className="px-1 text-sm font-semibold text-zinc-900 dark:text-gold-300">Onay</legend>
              {untouched ? (
                <p className="text-sm text-zinc-800 dark:text-zinc-200">
                  Metin hâlâ yapay zekânın yazdığı haliyle. Her cümleyi sohbetle karşılaştırın; yanlış veya fazla bilgi
                  varsa düzeltin.
                </p>
              ) : null}
              <label className="flex min-h-11 items-start gap-3 text-base text-zinc-900 dark:text-zinc-100">
                <input type="checkbox" name="reviewed" className="mt-1 size-5 accent-gold-500" />
                <span>Taslağı baştan sona okudum, sohbetle karşılaştırıp gerekli düzeltmeleri yaptım.</span>
              </label>
              <button type="submit" formAction={approveAction} disabled={pending} className={`${panelButtonClass} self-start`}>
                {approving ? "Onaylanıyor..." : "Kaydet ve onayla"}
              </button>
            </fieldset>
          ) : null}
        </>
      ) : null}

      <div className="flex flex-col gap-2 border-t border-zinc-300 pt-3 dark:border-zinc-700">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled
            aria-describedby={`${id}-send`}
            className={`${panelButtonClass} cursor-not-allowed`}
          >
            Avukata gönder
          </button>
          {canSend ? (
            <button type="button" onClick={copy} className={panelSecondaryButtonClass}>
              {copied ? "Kopyalandı" : "Metni kopyala"}
            </button>
          ) : null}
        </div>
        <p id={`${id}-send`} className={hint}>
          {sent
            ? "Bu özet gönderildi; artık değiştirilemez."
            : canSend
              ? "E-posta ile gönderim henüz kurulmadı. Şimdilik metni kopyalayıp avukata kendiniz gönderin."
              : "Önce metni onaylayın. Onaylanmamış taslak avukata gönderilemez."}
        </p>
      </div>

      <div aria-live="polite" className="flex flex-col gap-2">
        {[saveState, approveState].map((s, i) =>
          s?.error ? (
            <PanelMessage key={i} kind="error">{s.error}</PanelMessage>
          ) : s?.ok ? (
            <PanelMessage key={i} kind="success">{s.message}</PanelMessage>
          ) : null,
        )}
      </div>
    </form>
  );
}

export function DeleteSummaryButton({ contactId, summaryId }: { contactId: string; summaryId: string }) {
  const [state, action, pending] = useActionState(deleteSummaryAction, undefined);
  const [confirming, setConfirming] = useState(false);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="contactId" value={contactId} />
      <input type="hidden" name="summaryId" value={summaryId} />
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-zinc-900 dark:text-zinc-100">Bu özet kalıcı olarak silinsin mi?</span>
          <button type="submit" disabled={pending} className={panelSecondaryButtonClass}>
            {pending ? "Siliniyor..." : "Evet, sil"}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className={panelSecondaryButtonClass}>
            Vazgeç
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={`${panelSecondaryButtonClass} self-start`}>
          Özeti sil
        </button>
      )}
      {state?.error ? <PanelMessage kind="error">{state.error}</PanelMessage> : null}
    </form>
  );
}
