import { Suspense } from "react";
import { AddStaffForm } from "@/components/panel/add-staff-form";
import { StaffRowControls } from "@/components/panel/staff-row-controls";
import { PageHeading, PanelMessage, panelCardClass } from "@/components/panel/ui";
import { roleLabel } from "@/lib/staff/access";
import { requireAdmin } from "@/lib/staff/context";
import { listTeam, type TeamMember } from "@/lib/staff/team";

export const metadata = { title: "Ekip | Patientside Panel" };

async function TeamList() {
  const me = await requireAdmin();
  let team: TeamMember[];
  try {
    team = await listTeam();
  } catch {
    return <PanelMessage kind="error">Ekip listesi yüklenemedi. Biraz sonra tekrar deneyin.</PanelMessage>;
  }
  if (team.length === 0) {
    return <p className="text-base text-zinc-700 dark:text-zinc-300">Henüz ekip üyesi yok.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {team.map((m) => (
        <li key={m.userId} className={`${panelCardClass} flex flex-col gap-3`}>
          <div className="flex flex-col gap-1">
            <p className="break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {m.fullName || "İsimsiz"}
              {m.userId === me.userId ? " (siz)" : ""}
            </p>
            <p className="break-all text-sm text-zinc-700 dark:text-zinc-300">{m.email ?? "E-posta yok"}</p>
            <p className="flex flex-wrap gap-2 text-sm">
              <span className="rounded-md border border-zinc-500 px-2 py-0.5 text-zinc-900 dark:text-zinc-100">
                {roleLabel(m.role)}
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 ${
                  m.active
                    ? "border-green-700 text-green-900 dark:border-green-400 dark:text-green-200"
                    : "border-zinc-500 text-zinc-700 dark:text-zinc-300"
                }`}
              >
                {m.active ? "Aktif" : "Pasif"}
              </span>
            </p>
            <p className="text-sm text-zinc-800 dark:text-zinc-200">
              İki adımlı doğrulama:{" "}
              <span className="font-medium">{m.mfaEnabled === null ? "Bilinmiyor" : m.mfaEnabled ? "Açık" : "Kapalı"}</span>
            </p>
          </div>
          <StaffRowControls
            userId={m.userId}
            role={m.role}
            active={m.active}
            isSelf={m.userId === me.userId}
          />
        </li>
      ))}
    </ul>
  );
}

async function AddStaffSection() {
  await requireAdmin();
  return <AddStaffForm />;
}

export default function TeamPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <PageHeading>Ekip</PageHeading>
      <section aria-labelledby="add-heading" className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 id="add-heading" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Yeni çalışan ekle
        </h2>
        <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
          <AddStaffSection />
        </Suspense>
      </section>
      <section aria-labelledby="team-heading" className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 id="team-heading" className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Ekip üyeleri
        </h2>
        <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
          <TeamList />
        </Suspense>
      </section>
    </div>
  );
}
