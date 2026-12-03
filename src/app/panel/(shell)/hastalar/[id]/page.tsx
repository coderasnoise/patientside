import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdvisorForm } from "@/components/panel/advisor-form";
import { Badge } from "@/components/panel/badge";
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

function Periods({ card, staff }: { card: PatientCard; staff: StaffOption[] }) {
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
              </dl>
              {p.status === "active" ? (
                <AdvisorForm
                  contactId={card.id}
                  periodId={p.id}
                  currentAdvisorId={p.advisorId}
                  options={options}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Payments({ card }: { card: PatientCard }) {
  return (
    <section aria-labelledby="payments-heading" className="flex flex-col gap-3">
      <h2 id="payments-heading" className={h2}>Ödemeler</h2>
      {card.payments.length === 0 ? (
        <p className={`text-base ${muted}`}>Ödeme yok.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {card.payments.map((p) => (
            <li key={p.id} className={`${panelCardClass} flex flex-wrap items-start justify-between gap-3`}>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">
                  {money(p.amountMinor, p.currency)}
                </p>
                <p className={`break-words text-sm ${muted}`}>{p.packageName || "Paket"}</p>
                <p className={`text-sm ${muted}`}>
                  {p.paidAt ? `Ödeme tarihi: ${formatDate(p.paidAt)}` : `Oluşturulma: ${formatDate(p.createdAt)}`}
                </p>
              </div>
              <Badge tone={paymentStatusTone(p.status, p.disputed)}>{paymentStatusLabel(p.status, p.disputed)}</Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function CardContent({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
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
      <Periods card={card} staff={staff} />
      <Payments card={card} />
    </div>
  );
}

export default function PatientCardPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/panel/hastalar"
        className={`inline-flex min-h-11 items-center self-start text-base text-blue-800 underline dark:text-blue-300 ${panelFocusRing}`}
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
