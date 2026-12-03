import { Suspense } from "react";
import { MfaSettings } from "@/components/panel/mfa-settings";
import { PageHeading, PanelMessage } from "@/components/panel/ui";
import { isStaffMfaRequired } from "@/lib/env";
import { getMfaStatus, requireStaff } from "@/lib/staff/context";

export const metadata = {
  title: "Güvenlik | Patientside Panel",
  robots: { index: false, follow: false },
};

type Search = Promise<{ bildirim?: string | string[]; durum?: string | string[] }>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

async function Content({ searchParams }: { searchParams: Search }) {
  // Must stay reachable at aal1 (enrolling happens here), hence the path.
  await requireStaff({ path: "/panel/guvenlik" });
  const { bildirim, durum } = await searchParams;
  const status = await getMfaStatus();
  const required = isStaffMfaRequired();

  return (
    <div className="flex flex-col gap-4">
      {first(bildirim) === "zorunlu" ? (
        <PanelMessage kind="error">
          Panele devam etmek için iki adımlı doğrulamayı açmanız gerekiyor. Aşağıdaki adımları izleyin.
        </PanelMessage>
      ) : null}
      {first(durum) === "acildi" ? (
        <PanelMessage kind="success">İki adımlı doğrulama açıldı. Bundan sonra girişte uygulamadaki kod istenecek.</PanelMessage>
      ) : null}
      {first(durum) === "kapandi" ? (
        <PanelMessage kind="success">İki adımlı doğrulama kapatıldı.</PanelMessage>
      ) : null}
      {status.hasVerifiedFactor === null ? (
        <PanelMessage kind="error">Doğrulama durumu okunamadı. Sayfayı yenileyin veya biraz sonra tekrar deneyin.</PanelMessage>
      ) : (
        <MfaSettings enabled={status.hasVerifiedFactor} required={required} />
      )}
    </div>
  );
}

export default function SecurityPage({ searchParams }: { searchParams: Search }) {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeading>Güvenlik</PageHeading>
      <p className="text-base text-zinc-800 dark:text-zinc-200">
        Panelde hastalarla yapılan yazışmalar sağlık bilgisi içerebilir. İki adımlı doğrulama, şifreniz ele geçirilse bile
        hesabınıza girilmesini zorlaştırır.
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
