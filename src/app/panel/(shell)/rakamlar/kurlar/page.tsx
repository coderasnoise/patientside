import { Suspense } from "react";
import { FxRateForm } from "@/components/panel/fx-rate-form";
import { NumbersTabs } from "@/components/panel/numbers-tabs";
import { PageHeading, PanelMessage } from "@/components/panel/ui";
import { listRecentRates, type StoredRate } from "@/lib/numbers/data";
import { currentTimeMs } from "@/lib/sla/now";
import { requireAdmin } from "@/lib/staff/context";
import { istanbulDateOf } from "@/lib/time/istanbul";

export const metadata = { title: "Kurlar | Patientside Panel" };

const muted = "text-zinc-700 dark:text-zinc-300";
const SOURCE_LABELS: Record<string, string> = { tcmb: "TCMB (otomatik)", manual: "Elle girildi" };

function formatDay(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

async function Content() {
  await requireAdmin();
  const now = currentTimeMs();
  let rates: StoredRate[] | null = null;
  try {
    rates = await listRecentRates(now);
  } catch {
    rates = null;
  }
  return (
    <>
      <section aria-labelledby="manual-heading" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 id="manual-heading" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Kuru elle gir</h2>
        <p className={`text-sm ${muted}`}>
          Kurlar her gün TCMB&apos;den otomatik alınır (GBP ve EUR, döviz alış kuru). Eksik bir günü ya da hatalı bir kuru buradan
          düzeltebilirsiniz; elle girilen kur otomatik olarak değiştirilmez.
        </p>
        <FxRateForm today={istanbulDateOf(now)} />
      </section>
      <section aria-labelledby="recent-heading" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 id="recent-heading" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Son 14 günün kurları</h2>
        {rates === null ? (
          <PanelMessage kind="error">Kurlar yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>
        ) : rates.length === 0 ? (
          <p className={`text-base ${muted}`}>Son 14 günde kayıtlı kur yok. Hafta sonu ve resmi tatillerde TCMB yeni kur yayınlamaz.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-96 border-collapse text-left text-sm">
              <caption className="sr-only">Son 14 günün kurları</caption>
              <thead>
                <tr className="border-b border-zinc-400 text-zinc-900 dark:border-zinc-600 dark:text-zinc-100">
                  <th scope="col" className="py-2 pr-3 font-semibold">Tarih</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Para birimi</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">1 birim = TL</th>
                  <th scope="col" className="py-2 font-semibold">Kaynak</th>
                </tr>
              </thead>
              <tbody>
                {rates.map((r) => (
                  <tr key={`${r.rateDate}-${r.currency}`} className="border-b border-zinc-200 dark:border-zinc-800">
                    <td className="py-2 pr-3">{formatDay(r.rateDate)}</td>
                    <td className="py-2 pr-3">{r.currency}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 4, maximumFractionDigits: 6 }).format(r.tryPerUnit)}
                    </td>
                    <td className="py-2">{SOURCE_LABELS[r.source] ?? r.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default function RatesPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeading>Kurlar</PageHeading>
      <NumbersTabs current="kurlar" />
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <Content />
      </Suspense>
    </div>
  );
}
