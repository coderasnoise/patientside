import Link from "next/link";
import { Badge } from "@/components/panel/badge";
import { DeleteSummaryButton, DraftForm, SummaryEditor } from "@/components/panel/lawyer-summary";
import { PanelMessage, panelCardClass, panelFocusRing } from "@/components/panel/ui";
import { BODY_MAX, TRANSCRIPT_MAX } from "@/lib/lawyer-summary/draft";
import type { SummaryPage, SummaryPeriod, SummaryRow } from "@/lib/lawyer-summary/data";
import { periodStatusLabel, periodStatusTone } from "@/lib/patients/labels";
import { formatDate } from "@/lib/patients/search";

// Task 3.13: presentational part of the lawyer summary page (data is loaded by the page).

const muted = "text-zinc-700 dark:text-zinc-300";
const h2 = "text-lg font-semibold text-zinc-900 dark:text-zinc-50";
const link = `inline-flex min-h-11 items-center text-base text-blue-800 underline dark:text-gold-300 ${panelFocusRing}`;

function SummaryCard({
  contactId,
  s,
  names,
  isAdmin,
}: {
  contactId: string;
  s: SummaryRow;
  names: Map<string, string>;
  isAdmin: boolean;
}) {
  const who = (id: string | null) => (id ? (names.get(id.toLowerCase()) ?? "Bilinmiyor") : "-");
  const sent = s.sentAt !== null;
  return (
    <li id={`ozet-${s.id}`} className={`${panelCardClass} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Özet · {formatDate(s.createdAt)}</p>
        {sent ? (
          <Badge tone="green">Gönderildi</Badge>
        ) : s.status === "approved" ? (
          <Badge tone="green">Onaylandı</Badge>
        ) : (
          <Badge tone="amber">Taslak, onay bekliyor</Badge>
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div className="flex gap-1">
          <dt className={muted}>Oluşturan:</dt>
          <dd className="text-zinc-900 dark:text-zinc-100">{who(s.createdBy)}</dd>
        </div>
        <div className="flex gap-1">
          <dt className={muted}>Son değişiklik:</dt>
          <dd className="text-zinc-900 dark:text-zinc-100">{formatDate(s.updatedAt)}</dd>
        </div>
        {s.approvedAt ? (
          <div className="flex gap-1">
            <dt className={muted}>Onaylayan:</dt>
            <dd className="text-zinc-900 dark:text-zinc-100">
              {who(s.approvedBy)}, {formatDate(s.approvedAt)}
            </dd>
          </div>
        ) : null}
        {s.sentAt ? (
          <div className="flex gap-1">
            <dt className={muted}>Gönderim:</dt>
            <dd className="break-all text-zinc-900 dark:text-zinc-100">
              {formatDate(s.sentAt)} · {s.sentTo}
            </dd>
          </div>
        ) : null}
      </dl>
      <SummaryEditor
        // Remount when the saved text changes so the editor starts from the stored version.
        key={`${s.id}-${s.updatedAt}`}
        contactId={contactId}
        summaryId={s.id}
        body={s.body}
        aiDraft={s.aiDraft}
        approved={s.status === "approved"}
        sent={sent}
        maxLength={BODY_MAX}
      />
      <details>
        <summary className={`${link} cursor-pointer`}>Yapay zekânın ilk taslağını göster</summary>
        <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-zinc-300 p-3 font-sans text-sm text-zinc-800 dark:border-zinc-700 dark:text-zinc-300">
          {s.aiDraft}
        </pre>
      </details>
      {isAdmin ? <DeleteSummaryButton contactId={contactId} summaryId={s.id} /> : null}
    </li>
  );
}

export function LawyerSummaryView({
  id,
  page,
  period,
  summaries,
  names,
  isAdmin,
  aiReady,
}: {
  id: string;
  page: SummaryPage;
  period: SummaryPeriod;
  summaries: SummaryRow[];
  names: Map<string, string>;
  isAdmin: boolean;
  aiReady: boolean;
}) {
  const back = (
    <Link href={`/panel/hastalar/${id}`} className={`${link} self-start`}>
      Hasta kartına dön
    </Link>
  );
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      {back}

      <section aria-labelledby="period-heading" className={`${panelCardClass} flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="period-heading" className="min-w-0 break-words text-xl font-semibold text-zinc-900 dark:text-zinc-50">
            {page.fullName || "İsimsiz"}
          </h2>
          <Badge tone={periodStatusTone(period.status)}>{periodStatusLabel(period.status)}</Badge>
        </div>
        <p className={`text-base ${muted}`}>
          {period.packageName || "Paket"} · {formatDate(period.startsAt)} – {formatDate(period.endsAt)}
        </p>
        <p className="text-base text-zinc-900 dark:text-zinc-100">
          Avukat:{" "}
          {period.lawyers.length > 0
            ? period.lawyers.map((l) => (l.contact ? `${l.name} (${l.contact})` : l.name)).join(", ")
            : "Henüz atanmadı (hasta kartından ekleyebilirsiniz)."}
        </p>
        {page.periods.length > 1 ? (
          <nav aria-label="Hizmet dönemleri" className="flex flex-wrap gap-x-4">
            {page.periods.map((p) =>
              p.id === period.id ? (
                <span key={p.id} aria-current="page" className="inline-flex min-h-11 items-center text-base font-semibold text-zinc-900 dark:text-gold-300">
                  {formatDate(p.startsAt)}
                </span>
              ) : (
                <Link key={p.id} href={`/panel/hastalar/${id}/avukat-ozeti?donem=${p.id}`} className={link}>
                  {formatDate(p.startsAt)}
                </Link>
              ),
            )}
          </nav>
        ) : null}
      </section>

      <section aria-labelledby="new-heading" className="flex flex-col gap-3">
        <h2 id="new-heading" className={h2}>Yeni taslak</h2>
        <div className={`${panelCardClass} flex flex-col gap-3`}>
          <p className={`text-base ${muted}`}>
            Yapay zekâ sohbetten bir taslak çıkarır. Taslak siz okuyup düzeltip onaylamadan avukata gönderilemez.
          </p>
          {aiReady ? (
            <DraftForm contactId={id} periodId={period.id} maxLength={TRANSCRIPT_MAX} />
          ) : (
            <PanelMessage kind="error">
              Yapay zekâ anahtarı (ANTHROPIC_API_KEY) ayarlı değil, taslak oluşturulamıyor. Yöneticiye haber verin.
            </PanelMessage>
          )}
        </div>
      </section>

      <section aria-labelledby="list-heading" className="flex flex-col gap-3">
        <h2 id="list-heading" className={h2}>Özetler</h2>
        {summaries.length === 0 ? (
          <p className={`text-base ${muted}`}>Bu hizmet dönemi için henüz özet yok.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {summaries.map((s) => (
              <SummaryCard key={s.id} contactId={id} s={s} names={names} isAdmin={isAdmin} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
