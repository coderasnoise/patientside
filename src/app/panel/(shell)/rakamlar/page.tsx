import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { NumbersTabs } from "@/components/panel/numbers-tabs";
import { PageHeading, PanelMessage, panelButtonClass, panelFocusRing, panelInputClass } from "@/components/panel/ui";
import { formatTry } from "@/lib/lawyers/validation";
import { formatMoney } from "@/lib/money";
import { getMonthNumbers } from "@/lib/numbers/data";
import { currentMonthIstanbul, monthOptions, monthRange, parseMonthParam } from "@/lib/numbers/month";
import { formatPercent, type MonthNumbers } from "@/lib/numbers/summary";
import { currentTimeMs } from "@/lib/sla/now";
import { requireAdmin } from "@/lib/staff/context";

export const metadata = { title: "Rakamlar | Patientside Panel" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const muted = "text-zinc-700 dark:text-zinc-300";
const h2 = "text-lg font-semibold text-zinc-900 dark:text-zinc-50";
const th = "py-2 pr-3 font-semibold";
const MISSING = "Kur eksik";

function Tile({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: "warn" | "alert" }) {
  const border =
    tone === "alert"
      ? "border-red-700 dark:border-red-400"
      : tone === "warn"
        ? "border-amber-700 dark:border-amber-400"
        : "border-zinc-300 dark:border-zinc-700";
  return (
    <div className={`flex flex-col gap-1 rounded-lg border bg-white p-4 dark:bg-zinc-900 ${border}`}>
      <dt className={`text-sm ${muted}`}>{label}</dt>
      <dd className="break-words text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{value}</dd>
      {note ? <dd className={`text-sm ${muted}`}>{note}</dd> : null}
    </div>
  );
}

function tryOrMissing(minor: number | null): ReactNode {
  return minor === null ? <span className="text-amber-900 dark:text-amber-200">{MISSING}</span> : formatTry(minor);
}

function MonthPicker({ selected, nowMs }: { selected: string; nowMs: number }) {
  const range = monthRange(selected);
  const current = currentMonthIstanbul(nowMs);
  const options = monthOptions(nowMs);
  if (!options.some((o) => o.value === selected)) options.push({ value: selected, label: range.label });
  const link = `inline-flex min-h-11 items-center rounded-md border border-zinc-500 px-4 text-base text-zinc-900 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800 ${panelFocusRing}`;
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <form action="/panel/rakamlar" method="get" className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1">
          <label htmlFor="ay" className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Ay</label>
          <select id="ay" name="ay" defaultValue={selected} className={panelInputClass}>
            {options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
        <button type="submit" className={panelButtonClass}>Göster</button>
      </form>
      <div className="flex gap-2">
        <Link href={`/panel/rakamlar?ay=${range.previous}`} className={link}>Önceki ay</Link>
        {selected < current ? (
          <Link href={`/panel/rakamlar?ay=${range.next}`} className={link}>Sonraki ay</Link>
        ) : null}
      </div>
    </div>
  );
}

function Revenue({ n }: { n: MonthNumbers }) {
  const missing = n.missingRateCurrencies;
  return (
    <section aria-labelledby="revenue-h" className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 id="revenue-h" className={h2}>Ciro ve masraf (tahmini)</h2>
      {missing.length > 0 ? (
        <PanelMessage kind="error">
          Kur eksik: {missing.join(", ")} için bu aydaki bazı ödemelerin tarihinde veya öncesinde kayıtlı kur yok. Yanlış bir
          toplam göstermemek için TL cirosu hesaplanmadı. Kuru{" "}
          <Link href="/panel/rakamlar/kurlar" className="font-medium underline underline-offset-2">Kurlar</Link> sayfasından girin.
          Aşağıda tutarlar özgün para birimleriyle gösteriliyor.
        </PanelMessage>
      ) : null}
      <dl className="grid gap-3 sm:grid-cols-3">
        <Tile label="Ciro (tahmini, TL)" value={tryOrMissing(n.revenueTryMinor)} note="İtirazlı ödemeler hariç" tone={missing.length > 0 ? "warn" : undefined} />
        <Tile label="Avukat masrafı (TL)" value={formatTry(n.lawyerCostTryMinor)} note="Bu ay atanan avukatlar" />
        <Tile label="Net (tahmini, TL)" value={tryOrMissing(n.netTryMinor)} note="Ciro eksi avukat masrafı" tone={missing.length > 0 ? "warn" : undefined} />
      </dl>
      <p className={`text-sm ${muted}`}>
        Tüm TL tutarları tahminidir: ödemenin tarihinde veya öncesindeki son TCMB döviz alış kuruyla hesaplanır. Gerçek
        hesaba geçen TL tutarı, iyzico canlı hesabı açıldığında iyzico&apos;dan alınacaktır.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full min-w-lg border-collapse text-left text-sm">
          <caption className="pb-2 text-left text-base font-semibold text-zinc-900 dark:text-zinc-50">Para birimine göre ciro</caption>
          <thead>
            <tr className="border-b border-zinc-400 text-zinc-900 dark:border-zinc-600 dark:text-zinc-100">
              <th scope="col" className={th}>Para birimi</th>
              <th scope="col" className={`${th} text-right`}>Ödeme sayısı</th>
              <th scope="col" className={`${th} text-right`}>Özgün tutar</th>
              <th scope="col" className="py-2 text-right font-semibold">Tahmini TL</th>
            </tr>
          </thead>
          <tbody>
            {n.revenueByCurrency.length === 0 ? (
              <tr><td colSpan={4} className={`py-3 ${muted}`}>Bu ay başarılı ödeme yok.</td></tr>
            ) : (
              n.revenueByCurrency.map((r) => (
                <tr key={r.currency} className="border-b border-zinc-200 dark:border-zinc-800">
                  <th scope="row" className="py-2 pr-3 font-medium">{r.currency}</th>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.count}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(r.amountMinor, r.currency, "tr-TR")}</td>
                  <td className="py-2 text-right tabular-nums">
                    {r.currency === "TRY" ? "Aynen" : r.estimatedTryMinor === null ? `${MISSING} (${r.missingRateCount} ödeme)` : formatTry(r.estimatedTryMinor)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-1 rounded-lg border border-zinc-300 p-4 dark:border-zinc-700">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">İtirazlı ödemeler (cirodan hariç)</h3>
        {n.disputedCount === 0 ? (
          <p className={`text-sm ${muted}`}>Bu ay itirazlı ödeme yok.</p>
        ) : (
          <p className="text-sm text-zinc-900 dark:text-zinc-100">
            {n.disputedCount} ödeme:{" "}
            {n.disputedByCurrency.map((d) => `${formatMoney(d.amountMinor, d.currency, "tr-TR")} (${d.count})`).join(" · ")}
          </p>
        )}
      </div>
    </section>
  );
}

function Packages({ n }: { n: MonthNumbers }) {
  return (
    <section aria-labelledby="pkg-h" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 id="pkg-h" className={h2}>Paket başına dağılım</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-md border-collapse text-left text-sm">
          <caption className="sr-only">Paket başına ödeme sayısı ve tahmini TL cirosu</caption>
          <thead>
            <tr className="border-b border-zinc-400 text-zinc-900 dark:border-zinc-600 dark:text-zinc-100">
              <th scope="col" className={th}>Paket</th>
              <th scope="col" className={`${th} text-right`}>Ödeme sayısı</th>
              <th scope="col" className="py-2 text-right font-semibold">Tahmini TL</th>
            </tr>
          </thead>
          <tbody>
            {n.packages.length === 0 ? (
              <tr><td colSpan={3} className={`py-3 ${muted}`}>Bu ay satılan paket yok.</td></tr>
            ) : (
              n.packages.map((p) => (
                <tr key={p.packageId} className="border-b border-zinc-200 dark:border-zinc-800">
                  <th scope="row" className="break-words py-2 pr-3 font-medium">{p.name}</th>
                  <td className="py-2 pr-3 text-right tabular-nums">{p.count}</td>
                  <td className="py-2 text-right tabular-nums">
                    {p.estimatedTryMinor === null ? `${MISSING} (${p.missingRateCount} ödeme)` : formatTry(p.estimatedTryMinor)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function People({ n }: { n: MonthNumbers }) {
  return (
    <section aria-labelledby="people-h" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 id="people-h" className={h2}>Hastalar ve ödemeler</h2>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile label="Yeni hasta" value={n.newPatients} note="İlk hizmet dönemi bu ay başlayanlar" />
        <Tile
          label="Dönüşüm oranı"
          value={formatPercent(n.conversionRate)}
          note={n.leadsCreated === 0 ? "Bu ay yeni kayıt yok" : `${n.newPatients} yeni hasta / ${n.leadsCreated} yeni kayıt`}
        />
        <Tile
          label="İlk mesajı bekleyenler"
          value={n.firstMessageWaiting}
          note={`Şu an, ${n.firstMessageOverdue} tanesinin 24 saati doldu`}
          tone={n.firstMessageOverdue > 0 ? "alert" : undefined}
        />
        <Tile label="Yarıda bırakılan ödeme" value={n.abandonedPayments} note="Bu ay başlayıp tamamlanmayan" />
        <Tile label="İtirazlı ödeme" value={n.disputedCount} note="Bu ay" tone={n.disputedCount > 0 ? "warn" : undefined} />
      </dl>
      <p className={`text-sm ${muted}`}>
        Dönüşüm oranı, bu ay ilk hizmet dönemi başlayan hastaların, bu ay oluşturulan tüm kayıtlara (ödemeden önceki adaylar dahil)
        oranıdır. Önceki aylardan gelen adaylar da yeni hasta olabileceği için oran %100&apos;ü aşabilir.
      </p>
    </section>
  );
}

async function Numbers({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const nowMs = currentTimeMs();
  const month = parseMonthParam((await searchParams).ay, nowMs);
  const range = monthRange(month);
  let numbers: MonthNumbers | null = null;
  try {
    numbers = await getMonthNumbers(range);
  } catch {
    numbers = null;
  }
  return (
    <>
      <MonthPicker selected={month} nowMs={nowMs} />
      <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">{range.label}</h2>
      {numbers === null ? (
        <PanelMessage kind="error">Rakamlar yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>
      ) : (
        <>
          <Revenue n={numbers} />
          <Packages n={numbers} />
          <People n={numbers} />
        </>
      )}
    </>
  );
}

export default function NumbersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeading>Rakamlar</PageHeading>
      <NumbersTabs current="rakamlar" />
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <Numbers searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
