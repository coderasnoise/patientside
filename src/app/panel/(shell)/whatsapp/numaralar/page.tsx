import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/panel/badge";
import { PageHeading, PanelMessage, panelCardClass } from "@/components/panel/ui";
import { AddNumberForm, NumberControls } from "@/components/panel/whatsapp-numbers";
import { listStaffDirectory } from "@/lib/patients/data";
import { requireAdmin } from "@/lib/staff/context";
import { createClient } from "@/lib/supabase/server";
import { numberStatusLabel, numberStatusTone } from "@/lib/whatsapp/inbox";

export const metadata = { title: "WhatsApp numaraları | Patientside Panel" };

const muted = "text-zinc-700 dark:text-zinc-300";

type NumberRow = {
  id: string;
  label: string;
  phone_e164: string | null;
  owner_staff_id: string | null;
  is_default: boolean;
  status: string;
  desired_state: string;
  last_seen_at: string | null;
};

async function Numbers() {
  await requireAdmin({ path: "/panel/whatsapp/numaralar", next: "/panel/whatsapp/numaralar" });
  const supabase = await createClient();
  const [{ data, error }, staff] = await Promise.all([
    supabase
      .from("wa_numbers")
      .select("id, label, phone_e164, owner_staff_id, is_default, status, desired_state, last_seen_at")
      .order("created_at"),
    listStaffDirectory().catch(() => []),
  ]);
  if (error) return <PanelMessage kind="error">Numaralar yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  const rows = (data ?? []) as NumberRow[];
  const names = new Map(staff.map((s) => [s.userId, s.fullName ?? "İsimsiz"]));
  const activeStaff = staff.filter((s) => s.active).map((s) => ({ userId: s.userId, name: s.fullName ?? "İsimsiz" }));

  return (
    <div className="flex flex-col gap-4">
      {rows.length === 0 ? <p className={`text-base ${muted}`}>Henüz numara yok.</p> : null}
      {rows.map((n) => (
        <section key={n.id} className={`${panelCardClass} flex flex-col gap-3`} aria-labelledby={`wa-n-${n.id}`}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`wa-n-${n.id}`} className="text-lg font-semibold">
              {n.label}
            </h2>
            <Badge tone={numberStatusTone(n.status)}>{numberStatusLabel(n.status)}</Badge>
            {n.is_default ? <Badge tone="blue">Genel numara</Badge> : null}
          </div>
          <p className={`text-sm ${muted}`}>
            {n.phone_e164 ?? "Telefon numarası bağlanınca görünür"} · Danışman:{" "}
            {n.owner_staff_id ? (names.get(n.owner_staff_id) ?? "Bilinmiyor") : "yok"}
          </p>
          <NumberControls numberId={n.id} desiredState={n.desired_state} status={n.status} />
        </section>
      ))}
      <section className={`${panelCardClass} flex flex-col gap-3`} aria-labelledby="wa-add">
        <h2 id="wa-add" className="text-lg font-semibold">
          Numara ekle
        </h2>
        <AddNumberForm staff={activeStaff} />
      </section>
    </div>
  );
}

export default function WhatsAppNumbersPage() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        <Link href="/panel/whatsapp" className="underline">
          WhatsApp
        </Link>
      </p>
      <PageHeading>WhatsApp numaraları</PageHeading>
      <PanelMessage kind="error">
        Bu bağlantı WhatsApp&apos;ın resmi yolu değildir; numara kapatılabilir. Toplu veya tanımadığınız kişilere mesaj
        göndermeyin. Her numaranın telefonu açık ve internete bağlı kalmalı.
      </PanelMessage>
      <Suspense fallback={<p className={`text-base ${muted}`}>Yükleniyor...</p>}>
        <Numbers />
      </Suspense>
    </div>
  );
}
