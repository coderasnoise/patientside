import { Suspense } from "react";
import { NumbersTabs } from "@/components/panel/numbers-tabs";
import { PageHeading, panelButtonClass, panelInputClass } from "@/components/panel/ui";
import { MAX_EXPORT_DAYS } from "@/lib/export/payments";
import { previousMonthDates } from "@/lib/numbers/month";
import { currentTimeMs } from "@/lib/sla/now";
import { requireAdmin } from "@/lib/staff/context";

export const metadata = { title: "Ödeme listesini dışa aktar | Patientside Panel" };

const muted = "text-zinc-700 dark:text-zinc-300";
const label = "text-sm font-medium text-zinc-900 dark:text-zinc-100";

async function ExportForm() {
  await requireAdmin();
  const { from, to } = previousMonthDates(currentTimeMs());
  return (
    <form action="/api/panel/payments-export" method="get" className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="export-from" className={label}>Başlangıç tarihi</label>
          <input id="export-from" name="from" type="date" required defaultValue={from} className={panelInputClass} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="export-to" className={label}>Bitiş tarihi</label>
          <input id="export-to" name="to" type="date" required defaultValue={to} className={panelInputClass} />
        </div>
      </div>
      <p className={`text-sm ${muted}`}>
        Tarihler dahildir ve İstanbul saatine göredir. En fazla {MAX_EXPORT_DAYS} günlük aralık seçilebilir. Varsayılan: geçen ay.
      </p>
      <button type="submit" className={`${panelButtonClass} self-start`}>
        CSV dosyasını indir
      </button>
    </form>
  );
}

export default function ExportPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeading>Ödeme listesini dışa aktar</PageHeading>
      <NumbersTabs current="disa-aktar" />
      <div role="note" className="rounded-md border border-amber-700 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-400 dark:bg-amber-400/10 dark:text-amber-100">
        Dosyada hastaların kişisel verileri (ad, e-posta, telefon) bulunur. Dosyayı yalnızca gerekli kişilerle paylaşın,
        güvenli bir yerde saklayın ve işiniz bitince silin.
      </div>
      <p className={`text-base ${muted}`}>
        Seçilen tarih aralığındaki tüm ödemeler (başarılı, bekleyen, başarısız, yarıda bırakılan ve itirazlı) indirilir.
        Excel&apos;de Türkçe karakterler doğru açılır. Tahmini TL sütunu, o günkü veya önceki son kurla hesaplanır; gerçek tutar
        değildir.
      </p>
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <ExportForm />
      </Suspense>
    </div>
  );
}
