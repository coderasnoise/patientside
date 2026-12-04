import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LawyerSummaryView } from "@/components/panel/lawyer-summary-view";
import { PageHeading, PanelMessage, panelFocusRing } from "@/components/panel/ui";
import { getSummaryPage, listSummaries, type SummaryPage, type SummaryRow } from "@/lib/lawyer-summary/data";
import { isSummaryAiConfigured } from "@/lib/lawyer-summary/generate";
import { listStaffDirectory } from "@/lib/patients/data";
import { requireStaff } from "@/lib/staff/context";
import { isUuid } from "@/lib/staff/validation";

export const metadata = { title: "Avukat özeti | Patientside Panel" };
// The draft call to Claude can take up to a minute; this covers the server actions of this page.
export const maxDuration = 120;

const muted = "text-zinc-700 dark:text-zinc-300";
const link = `inline-flex min-h-11 items-center text-base text-blue-800 underline dark:text-gold-300 ${panelFocusRing}`;

type Search = Promise<{ donem?: string | string[] }>;

async function Content({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const staffUser = await requireStaff();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();

  let page: SummaryPage | null;
  try {
    page = await getSummaryPage(id);
  } catch {
    return <PanelMessage kind="error">Sayfa yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  if (!page) notFound();

  const back = (
    <Link href={`/panel/hastalar/${id}`} className={`${link} self-start`}>
      Hasta kartına dön
    </Link>
  );
  if (page.periods.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p className={`text-base ${muted}`}>Bu hastanın hizmet dönemi yok. Avukat özeti bir hizmet dönemine bağlanır.</p>
      </div>
    );
  }

  const wanted = typeof sp.donem === "string" ? sp.donem.toLowerCase() : null;
  const period =
    page.periods.find((p) => p.id.toLowerCase() === wanted) ??
    page.periods.find((p) => p.status === "active") ??
    page.periods[0];

  let summaries: SummaryRow[];
  let names: Map<string, string>;
  try {
    const [rows, staff] = await Promise.all([listSummaries(period.id), listStaffDirectory()]);
    summaries = rows;
    names = new Map(staff.map((s) => [s.userId.toLowerCase(), s.fullName || "İsimsiz"]));
  } catch {
    return <PanelMessage kind="error">Özetler yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  return (
    <LawyerSummaryView
      id={id}
      page={page}
      period={period}
      summaries={summaries}
      names={names}
      isAdmin={staffUser.role === "admin"}
      aiReady={isSummaryAiConfigured()}
    />
  );
}

export default function LawyerSummaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Search;
}) {
  return (
    <div className="flex flex-col gap-4">
      <PageHeading>Avukat özeti</PageHeading>
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
