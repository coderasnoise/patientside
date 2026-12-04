import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/panel/badge";
import {
  PageHeading,
  PanelMessage,
  panelButtonClass,
  panelCardClass,
  panelFocusRing,
  panelInputClass,
} from "@/components/panel/ui";
import { SlaBadge } from "@/components/panel/sla-badge";
import { getDisputedContactIds, getFirstMessageQueue, searchPatients, type PatientRow } from "@/lib/patients/data";
import { contactStatusLabel, contactStatusTone } from "@/lib/patients/labels";
import {
  MAX_QUERY_LENGTH,
  PAGE_SIZE,
  STATUS_FILTERS,
  buildListHref,
  formatDate,
  pageCount,
  parseListParams,
  type PatientListParams,
} from "@/lib/patients/search";
import { currentTimeMs } from "@/lib/sla/now";
import { requireStaff } from "@/lib/staff/context";

export const metadata = { title: "Hastalar | Patientside Panel" };

const dash = "-";
const muted = "text-zinc-700 dark:text-zinc-300";

function Filters({ params }: { params: PatientListParams }) {
  return (
    <nav aria-label="Duruma göre filtre" className="flex flex-wrap gap-2">
      {STATUS_FILTERS.map((f) => {
        const current = f.value === params.status;
        return (
          <Link
            key={f.label}
            href={buildListHref({ q: params.q, status: f.value })}
            aria-current={current ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold transition-colors duration-300 ease-brand ${panelFocusRing} ${
              current
                ? "border-blue-700 bg-blue-700 text-white dark:border-gold-400 dark:bg-gold-400 dark:text-blue-950"
                : "border-zinc-400 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-white"
            }`}
          >
            {f.label}
          </Link>
        );
      })}
    </nav>
  );
}

function SearchForm({ params }: { params: PatientListParams }) {
  return (
    <form action="/panel/hastalar" method="get" role="search" className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <div className="flex flex-1 flex-col gap-1">
        <label htmlFor="q" className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
          Ad, e-posta veya telefon
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={params.q}
          maxLength={MAX_QUERY_LENGTH}
          autoComplete="off"
          className={panelInputClass}
        />
        <p className={`text-sm ${muted}`}>Telefon için numaranın son rakamlarını yazabilirsiniz.</p>
      </div>
      {params.status ? <input type="hidden" name="durum" value={params.status} /> : null}
      <button type="submit" className={panelButtonClass}>
        Ara
      </button>
    </form>
  );
}

// Per-contact extras for the list: the oldest unmessaged period (24 h timer) and the objection flag.
type Extras = { sla: Map<string, string>; disputed: Set<string>; now: number };

function StatusBadge({ row, extras }: { row: PatientRow; extras: Extras }) {
  const paidAt = extras.sla.get(row.id);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className="inline-flex flex-wrap items-center gap-1">
        <Badge tone={contactStatusTone(row.status)}>{contactStatusLabel(row.status)}</Badge>
        {extras.disputed.has(row.id) ? <Badge tone="red">İtiraz</Badge> : null}
      </span>
      {paidAt ? (
        <span className="flex flex-col items-start gap-0.5">
          <span className="text-sm text-zinc-700 dark:text-zinc-300">İlk mesaj bekleniyor</span>
          <SlaBadge paidAt={paidAt} now={extras.now} />
        </span>
      ) : null}
    </span>
  );
}

function Table({ rows, extras }: { rows: PatientRow[]; extras: Extras }) {
  return (
    <div className="hidden overflow-hidden rounded-2xl border border-zinc-200 bg-white md:block dark:border-zinc-800 dark:bg-zinc-900">
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <caption className="sr-only">Hasta listesi</caption>
        <thead>
          <tr className="border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-600 dark:border-zinc-800 dark:text-zinc-400 [&>th:first-child]:pl-5">
            <th scope="col" className="w-[16%] py-3 pr-3 font-semibold">Ad soyad</th>
            <th scope="col" className="w-[13%] py-3 pr-3 font-semibold">Telefon</th>
            <th scope="col" className="w-[17%] py-3 pr-3 font-semibold">E-posta</th>
            <th scope="col" className="w-[8%] py-3 pr-3 font-semibold">Ülke</th>
            <th scope="col" className="w-[14%] py-3 pr-3 font-semibold">Durum</th>
            <th scope="col" className="w-[13%] py-3 pr-3 font-semibold">Danışman</th>
            <th scope="col" className="w-[10%] py-3 pr-3 font-semibold">Erişim bitişi</th>
            <th scope="col" className="w-[8%] py-3 font-semibold"><span className="sr-only">Kart</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-zinc-200 align-middle text-zinc-900 transition-colors duration-300 ease-brand last:border-0 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-800/50 [&>td:first-child]:pl-5">
              <td className="break-words py-3 pr-3 font-medium">{r.fullName || "İsimsiz"}</td>
              <td className="break-all py-3 pr-3">{r.phone ?? dash}</td>
              <td className="break-all py-3 pr-3">{r.email ?? dash}</td>
              <td className="py-3 pr-3">{r.country ?? dash}</td>
              <td className="py-3 pr-3"><StatusBadge row={r} extras={extras} /></td>
              <td className="break-words py-3 pr-3">{r.advisorName ?? dash}</td>
              <td className="py-3 pr-3">{formatDate(r.activeUntil)}</td>
              <td className="py-3">
                <Link
                  href={`/panel/hastalar/${r.id}`}
                  className={`inline-flex min-h-11 items-center rounded-md text-blue-800 underline dark:text-gold-300 ${panelFocusRing}`}
                  aria-label={`${r.fullName || "İsimsiz"} kartını aç`}
                >
                  Kart
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cards({ rows, extras }: { rows: PatientRow[]; extras: Extras }) {
  return (
    <ul className="flex flex-col gap-3 md:hidden">
      {rows.map((r) => (
        <li key={r.id} className={`${panelCardClass} flex flex-col gap-2`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="min-w-0 break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {r.fullName || "İsimsiz"}
            </p>
            <StatusBadge row={r} extras={extras} />
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-zinc-900 dark:text-zinc-100">
            <dt className={muted}>Telefon</dt>
            <dd className="break-all">{r.phone ?? dash}</dd>
            <dt className={muted}>E-posta</dt>
            <dd className="break-all">{r.email ?? dash}</dd>
            <dt className={muted}>Ülke</dt>
            <dd>{r.country ?? dash}</dd>
            <dt className={muted}>Danışman</dt>
            <dd className="break-words">{r.advisorName ?? dash}</dd>
            <dt className={muted}>Erişim bitişi</dt>
            <dd>{formatDate(r.activeUntil)}</dd>
          </dl>
          <Link
            href={`/panel/hastalar/${r.id}`}
            className={`inline-flex min-h-11 items-center self-start text-base text-blue-800 underline dark:text-gold-300 ${panelFocusRing}`}
          >
            Kartı aç
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Pagination({ params, total }: { params: PatientListParams; total: number }) {
  const pages = pageCount(total);
  const linkClass = `inline-flex min-h-11 items-center rounded-full border border-zinc-400 px-5 text-sm font-semibold text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800 ${panelFocusRing}`;
  const disabledClass =
    "inline-flex min-h-11 items-center rounded-full border border-zinc-300 px-5 text-sm font-semibold text-zinc-500 dark:border-zinc-800 dark:text-zinc-500";
  return (
    <nav aria-label="Sayfalar" className="flex flex-wrap items-center justify-between gap-3">
      {params.page > 1 ? (
        <Link rel="prev" href={buildListHref({ ...params, page: params.page - 1 })} className={linkClass}>
          Önceki
        </Link>
      ) : (
        <span className={disabledClass} aria-disabled="true">Önceki</span>
      )}
      <p className={`text-sm ${muted}`}>
        Sayfa {params.page} / {pages}
      </p>
      {params.page < pages ? (
        <Link rel="next" href={buildListHref({ ...params, page: params.page + 1 })} className={linkClass}>
          Sonraki
        </Link>
      ) : (
        <span className={disabledClass} aria-disabled="true">Sonraki</span>
      )}
    </nav>
  );
}

async function Results({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaff();
  const params = parseListParams(await searchParams);
  let result: Awaited<ReturnType<typeof searchPatients>>;
  try {
    result = await searchPatients(params);
  } catch {
    return <PanelMessage kind="error">Liste yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  const { rows, total } = result;
  // Extras are best effort: if they fail the list still works.
  const extras: Extras = { sla: new Map(), disputed: new Set(), now: currentTimeMs() };
  try {
    const [queue, disputed] = await Promise.all([
      getFirstMessageQueue(),
      getDisputedContactIds(rows.map((r) => r.id)),
    ]);
    const onPage = new Set(rows.map((r) => r.id));
    for (const item of queue) {
      // queue is oldest payment first, so the first one per contact is the most urgent
      if (onPage.has(item.contactId) && !extras.sla.has(item.contactId)) extras.sla.set(item.contactId, item.paidAt);
    }
    extras.disputed = disputed;
  } catch {
    // ignore
  }
  const first = (params.page - 1) * PAGE_SIZE + 1;
  return (
    <div className="flex flex-col gap-4">
      <SearchForm params={params} />
      <Filters params={params} />
      <p className={`text-sm ${muted}`} role="status">
        {total === 0
          ? "Kayıt bulunamadı"
          : rows.length === 0
            ? `Bu sayfada kayıt yok. Toplam ${total} kayıt.`
            : `Toplam ${total} kayıt, ${first}-${first + rows.length - 1} arası gösteriliyor.`}
      </p>
      {rows.length > 0 ? (
        <>
          <Table rows={rows} extras={extras} />
          <Cards rows={rows} extras={extras} />
        </>
      ) : null}
      {total > 0 ? <Pagination params={params} total={total} /> : null}
    </div>
  );
}

export default function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="flex flex-col gap-4">
      <PageHeading>Hastalar</PageHeading>
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
