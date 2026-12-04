import Link from "next/link";
import { Suspense } from "react";
import { SlaBadge } from "@/components/panel/sla-badge";
import { PageHeading, PanelMessage, panelCardClass, panelFocusRing } from "@/components/panel/ui";
import { getFirstMessageQueue } from "@/lib/patients/data";
import { slaStatus } from "@/lib/sla/firstMessage";
import { currentTimeMs } from "@/lib/sla/now";
import { requireStaff } from "@/lib/staff/context";

export const metadata = { title: "Genel Bakış | Patientside Panel" };

const muted = "text-zinc-700 dark:text-zinc-300";

async function Home() {
  const staff = await requireStaff();
  let queue: Awaited<ReturnType<typeof getFirstMessageQueue>> | null = null;
  try {
    queue = await getFirstMessageQueue();
  } catch {
    queue = null;
  }
  const now = currentTimeMs();
  // The queue is ordered by payment time, which is also the order of time left.
  const overdue = queue ? queue.filter((q) => slaStatus({ paidAt: q.paidAt, now }).state === "overdue").length : 0;
  return (
    <div className="flex flex-col gap-4">
      {staff.role === "admin" && overdue > 0 ? (
        <div
          role="status"
          className="rounded-lg border-2 border-red-700 bg-red-50 p-4 text-base font-semibold text-red-900 dark:border-red-400 dark:bg-red-400/10 dark:text-red-100"
        >
          {overdue} hastanın 24 saatlik süresi doldu
        </div>
      ) : null}
      <p className="text-base text-zinc-800 dark:text-zinc-200">Hoş geldiniz, {staff.fullName || staff.email}.</p>
      <section aria-labelledby="queue-heading" className="flex flex-col gap-3">
        <h2 id="queue-heading" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          İlk mesajı bekleyenler
        </h2>
        <p className={`text-sm ${muted}`}>
          Ödemeden sonra hastaya 24 saat içinde ilk mesaj gönderilmelidir. Sayfayı yenileyince güncellenir.
        </p>
        {queue === null ? (
          <PanelMessage kind="error">Liste yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>
        ) : queue.length === 0 ? (
          <p className={`text-base ${muted}`}>İlk mesajı bekleyen hasta yok.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {queue.map((q) => (
              <li key={q.servicePeriodId} className={`${panelCardClass} flex flex-col gap-2`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">
                    {q.fullName || "İsimsiz"}
                  </p>
                  <SlaBadge paidAt={q.paidAt} now={now} />
                </div>
                <p className={`break-words text-sm ${muted}`}>
                  {q.packageName || "Paket"} · Danışman: {q.advisorName ?? "Atanmadı"}
                </p>
                <Link
                  href={`/panel/hastalar/${q.contactId}`}
                  className={`inline-flex min-h-11 items-center self-start text-base text-blue-800 underline dark:text-gold-300 ${panelFocusRing}`}
                >
                  Hasta kartını aç
                  <span className="sr-only">: {q.fullName || "İsimsiz"}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function PanelHome() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeading>Genel Bakış</PageHeading>
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <Home />
      </Suspense>
    </div>
  );
}
