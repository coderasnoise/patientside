import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdvisorForm } from "@/components/panel/advisor-form";
import { Badge } from "@/components/panel/badge";
import { DisputeToggle, FirstMessageButton } from "@/components/panel/card-actions";
import { ExtraPackageLink } from "@/components/panel/extra-package-link";
import { DeleteLawyerButton, LawyerForm } from "@/components/panel/lawyer-form";
import { SlaBadge } from "@/components/panel/sla-badge";
import { PageHeading, PanelMessage, panelCardClass, panelFocusRing } from "@/components/panel/ui";
import { getPatientCard, listStaffDirectory, type PatientCard, type StaffOption } from "@/lib/patients/data";
import {
  consentLabel,
  contactStatusLabel,
  contactStatusTone,
  paymentStatusLabel,
  paymentStatusTone,
  periodStatusLabel,
  periodStatusTone,
} from "@/lib/patients/labels";
import { formatDate } from "@/lib/patients/search";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { formatTry, istanbulDateInput, minorToTryInput } from "@/lib/lawyers/validation";
import { getSiteUrl } from "@/lib/env";
import { getActivePackages } from "@/lib/packages/queries";
import { paymentTotals } from "@/lib/payments/totals";
import { currentTimeMs } from "@/lib/sla/now";
import { requireStaff } from "@/lib/staff/context";
import { isUuid } from "@/lib/staff/validation";

export const metadata = { title: "Hasta kartı | Patientside Panel" };

const muted = "text-zinc-700 dark:text-zinc-300";
const h2 = "text-lg font-semibold text-zinc-900 dark:text-zinc-50";

function money(amountMinor: number, currency: CurrencyCode | null): string {
  return currency ? formatMoney(amountMinor, currency) : `${amountMinor / 100}`;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className={`text-sm ${muted}`}>{label}</dt>
      <dd className="break-words text-base text-zinc-900 dark:text-zinc-100">{children}</dd>
    </div>
  );
}

function Header({ card }: { card: PatientCard }) {
  return (
    <section aria-labelledby="info-heading" className={`${panelCardClass} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="info-heading" className="min-w-0 break-words text-xl font-semibold text-zinc-900 dark:text-zinc-50">
          {card.fullName || "İsimsiz"}
        </h2>
        <Badge tone={contactStatusTone(card.status)}>{contactStatusLabel(card.status)}</Badge>
      </div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <Field label="Telefon">{card.phone ?? "-"}</Field>
        <Field label="E-posta"><span className="break-all">{card.email ?? "-"}</span></Field>
        <Field label="Ülke">{card.country ?? "-"}</Field>
        <Field label="Kayıt tarihi">{formatDate(card.createdAt)}</Field>
        <Field label="Ödeme takibi için iletişim izni">{consentLabel(card.paymentFollowupConsent)}</Field>
        <Field label="Hizmet mesajları izni">{consentLabel(card.serviceMessagesConsent)}</Field>
      </dl>
    </section>
  );
}

function Periods({
  card,
  staff,
  now,
  isAdmin,
}: {
  card: PatientCard;
  staff: StaffOption[];
  now: number;
  isAdmin: boolean;
}) {
  const names = new Map(staff.map((s) => [s.userId.toLowerCase(), s.fullName || "İsimsiz"]));
  const nameOf = (id: string | null) => (id ? (names.get(id.toLowerCase()) ?? "Bilinmiyor") : "Atanmadı");
  const options = staff.filter((s) => s.active).map((s) => ({ userId: s.userId, label: s.fullName || "İsimsiz" }));
  return (
    <section aria-labelledby="periods-heading" className="flex flex-col gap-3">
      <h2 id="periods-heading" className={h2}>Hizmet dönemleri</h2>
      {card.periods.length === 0 ? (
        <p className={`text-base ${muted}`}>Hizmet dönemi yok.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {card.periods.map((p) => (
            <li key={p.id} className={`${panelCardClass} flex flex-col gap-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">
                  {p.packageName || "Paket"}
                </p>
                <Badge tone={periodStatusTone(p.status)}>{periodStatusLabel(p.status)}</Badge>
              </div>
              <dl className="grid gap-3 sm:grid-cols-2">
                <Field label="Başlangıç">{formatDate(p.startsAt)}</Field>
                <Field label="Erişim bitişi">{formatDate(p.endsAt)}</Field>
                <Field label="Ödeme tutarı">
                  {p.payment ? money(p.payment.amountMinor, p.payment.currency) : "-"}
                </Field>
                <Field label="Ödeme durumu">
                  {p.payment ? (
                    <Badge tone={paymentStatusTone(p.payment.status, p.payment.disputed)}>
                      {paymentStatusLabel(p.payment.status, p.payment.disputed)}
                    </Badge>
                  ) : (
                    "-"
                  )}
                </Field>
                <Field label="Satış">{nameOf(p.salesId)}</Field>
                <Field label="Danışman">{nameOf(p.advisorId)}</Field>
                {p.status === "active" ? (
                  <Field label="İlk mesaj (24 saat)">
                    {p.firstMessageSentAt ? (
                      <Badge tone="zinc">Gönderildi: {formatDate(p.firstMessageSentAt)}</Badge>
                    ) : p.payment?.paidAt && p.payment.status === "succeeded" ? (
                      <SlaBadge paidAt={p.payment.paidAt} now={now} />
                    ) : (
                      "-"
                    )}
                  </Field>
                ) : null}
              </dl>
              {p.status === "active" && !p.firstMessageSentAt && p.payment?.status === "succeeded" ? (
                <FirstMessageButton contactId={card.id} periodId={p.id} />
              ) : null}
              {p.status === "active" ? (
                <AdvisorForm
                  contactId={card.id}
                  periodId={p.id}
                  currentAdvisorId={p.advisorId}
                  options={options}
                />
              ) : null}
              <Lawyers contactId={card.id} period={p} isAdmin={isAdmin} today={istanbulDateInput(new Date(now))} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Lawyers({
  contactId,
  period,
  isAdmin,
  today,
}: {
  contactId: string;
  period: PatientCard["periods"][number];
  isAdmin: boolean;
  today: string;
}) {
  return (
    <section aria-label="Avukat" className="flex flex-col gap-3 border-t border-zinc-300 pt-3 dark:border-zinc-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Avukat</h3>
        <Link
          href={`/panel/hastalar/${contactId}/avukat-ozeti?donem=${period.id}`}
          className={`inline-flex min-h-11 items-center text-base text-blue-800 underline dark:text-gold-300 ${panelFocusRing}`}
        >
          Avukat özeti
        </Link>
      </div>
      {period.lawyers.length === 0 ? <p className={`text-base ${muted}`}>Avukat atanmadı.</p> : null}
      {period.lawyers.map((l) => (
        <div key={l.id} className="flex flex-col gap-3 rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Avukat">{l.name}</Field>
            <Field label="İletişim"><span className="break-all">{l.contact ?? "-"}</span></Field>
            <Field label="Atama tarihi">{formatDate(l.assignedAt)}</Field>
            <Field label="Maliyet (TL)">{formatTry(l.costMinor)}</Field>
          </dl>
          <details>
            <summary className={`inline-flex min-h-11 cursor-pointer items-center text-base text-blue-800 underline dark:text-gold-300 ${panelFocusRing}`}>
              Düzenle
            </summary>
            <div className="pt-2">
              <LawyerForm
                contactId={contactId}
                periodId={period.id}
                submitLabel="Kaydet"
                defaults={{
                  lawyerId: l.id,
                  name: l.name,
                  contact: l.contact ?? "",
                  date: istanbulDateInput(l.assignedAt),
                  cost: minorToTryInput(l.costMinor),
                }}
              />
            </div>
          </details>
          {isAdmin ? <DeleteLawyerButton contactId={contactId} lawyerId={l.id} /> : null}
        </div>
      ))}
      <details>
        <summary className={`inline-flex min-h-11 cursor-pointer items-center text-base text-blue-800 underline dark:text-gold-300 ${panelFocusRing}`}>
          Avukat ekle
        </summary>
        <div className="pt-2">
          <LawyerForm
            contactId={contactId}
            periodId={period.id}
            submitLabel="Avukat ekle"
            defaults={{ name: "", contact: "", date: today, cost: "" }}
          />
        </div>
      </details>
    </section>
  );
}

function Payments({ card }: { card: PatientCard }) {
  const totals = paymentTotals(card.payments);
  const totalEntries = Object.entries(totals) as Array<[CurrencyCode, NonNullable<(typeof totals)[CurrencyCode]>]>;
  return (
    <section aria-labelledby="payments-heading" className="flex flex-col gap-3">
      <h2 id="payments-heading" className={h2}>Ödemeler</h2>
      {totalEntries.length > 0 ? (
        <ul className={`${panelCardClass} flex flex-col gap-1 text-base text-zinc-900 dark:text-zinc-100`} aria-label="Toplamlar">
          {totalEntries.map(([cur, t]) => (
            <li key={cur} className="break-words">
              <span className="font-semibold">{cur}:</span> {formatMoney(t.confirmedMinor, cur)} (itirazsız)
              {t.disputedCount > 0 ? (
                <>
                  {" "}
                  <span className="text-red-900 dark:text-red-200">
                    + İtirazlı: {formatMoney(t.disputedMinor, cur)} ({t.disputedCount} ödeme, toplama dahil değil)
                  </span>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {card.payments.length === 0 ? (
        <p className={`text-base ${muted}`}>Ödeme yok.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {card.payments.map((p) => (
            <li key={p.id} className={`${panelCardClass} flex flex-col gap-3`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <p className="break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">
                  {money(p.amountMinor, p.currency)}
                </p>
                <p className={`break-words text-sm ${muted}`}>{p.packageName || "Paket"}</p>
                <p className={`text-sm ${muted}`}>
                  {p.paidAt ? `Ödeme tarihi: ${formatDate(p.paidAt)}` : `Oluşturulma: ${formatDate(p.createdAt)}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={paymentStatusTone(p.status)}>{paymentStatusLabel(p.status)}</Badge>
                {p.disputed ? <Badge tone="red">İtiraz</Badge> : null}
              </div>
              </div>
              <DisputeToggle contactId={card.id} paymentId={p.id} disputed={p.disputed} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function ExtraPackageSection() {
  let packages: Awaited<ReturnType<typeof getActivePackages>> = [];
  let failed = false;
  try {
    packages = await getActivePackages();
  } catch {
    failed = true;
  }
  let siteUrl: string | null = null;
  try {
    siteUrl = getSiteUrl();
  } catch {
    siteUrl = null;
  }
  const options = packages
    .filter((p) => Object.keys(p.prices).length > 0)
    .map((p) => ({ id: p.id, name: p.name, prices: p.prices }));
  return (
    <section aria-labelledby="extra-heading" className="flex flex-col gap-3">
      <h2 id="extra-heading" className={h2}>Ek paket linki</h2>
      <div className={panelCardClass}>
        {failed ? (
          <PanelMessage kind="error">Paketler yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>
        ) : siteUrl === null ? (
          <PanelMessage kind="error">Site adresi (NEXT_PUBLIC_SITE_URL) ayarlı değil; bağlantı oluşturulamaz.</PanelMessage>
        ) : (
          <ExtraPackageLink packages={options} siteUrl={siteUrl} />
        )}
      </div>
    </section>
  );
}

async function CardContent({ params }: { params: Promise<{ id: string }> }) {
  const staffUser = await requireStaff();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let card: PatientCard | null;
  let staff: StaffOption[];
  try {
    [card, staff] = await Promise.all([getPatientCard(id), listStaffDirectory()]);
  } catch {
    return <PanelMessage kind="error">Hasta kartı yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  if (!card) notFound();
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <Header card={card} />
      <Periods card={card} staff={staff} now={currentTimeMs()} isAdmin={staffUser.role === "admin"} />
      <ExtraPackageSection />
      <Payments card={card} />
    </div>
  );
}

export default function PatientCardPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/panel/hastalar"
        className={`inline-flex min-h-11 items-center self-start text-base text-blue-800 underline dark:text-gold-300 ${panelFocusRing}`}
      >
        Hasta listesine dön
      </Link>
      <PageHeading>Hasta kartı</PageHeading>
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <CardContent params={params} />
      </Suspense>
    </div>
  );
}
