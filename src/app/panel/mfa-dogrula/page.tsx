import { Suspense } from "react";
import { redirect } from "next/navigation";
import { MfaChallengeForm } from "@/components/panel/mfa-challenge-form";
import { PageHeading, PanelMessage } from "@/components/panel/ui";
import { getMfaStatus, requireStaff } from "@/lib/staff/context";
import { panelNextPath } from "@/lib/staff/mfa";

export const metadata = {
  title: "Doğrulama kodu | Patientside Panel",
  robots: { index: false, follow: false },
};

type Search = Promise<{ next?: string | string[] }>;

async function Guarded({ searchParams }: { searchParams: Search }) {
  // Reachable at aal1 (that is the point of this page), hence the path.
  await requireStaff({ path: "/panel/mfa-dogrula" });
  const { next } = await searchParams;
  const target = panelNextPath(Array.isArray(next) ? next[0] : next);
  const status = await getMfaStatus();
  if (status.aal === "aal2") redirect(target);
  if (status.hasVerifiedFactor === false) redirect("/panel/guvenlik");
  if (status.hasVerifiedFactor === null) {
    return <PanelMessage kind="error">Doğrulama durumu okunamadı. Sayfayı yenileyin veya biraz sonra tekrar deneyin.</PanelMessage>;
  }
  return <MfaChallengeForm next={target} />;
}

export default function MfaChallengePage({ searchParams }: { searchParams: Search }) {
  return (
    <main
      lang="tr"
      className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12 text-zinc-900 dark:text-zinc-100"
    >
      <PageHeading>İki adımlı doğrulama</PageHeading>
      <p className="text-base text-zinc-800 dark:text-zinc-200">
        Devam etmek için doğrulama uygulamanızdaki 6 haneli kodu girin.
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <Guarded searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
