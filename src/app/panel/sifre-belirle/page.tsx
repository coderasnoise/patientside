import { Suspense } from "react";
import { SetPasswordForm } from "@/components/panel/set-password-form";
import { PageHeading } from "@/components/panel/ui";
import { requireStaff } from "@/lib/staff/context";

export const metadata = {
  title: "Şifre belirle | Patientside Panel",
  robots: { index: false, follow: false },
};

async function Guarded() {
  // The invite link signs the person in; without a session (or when they are not
  // active staff) this redirects to /login or shows a 404.
  await requireStaff();
  return <SetPasswordForm />;
}

export default function SetPasswordPage() {
  return (
    <main
      lang="tr"
      className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12 text-zinc-900 dark:text-zinc-100"
    >
      <PageHeading>Şifre belirle</PageHeading>
      <p className="text-base text-zinc-800 dark:text-zinc-200">
        Hesabınızı kullanmaya başlamak için bir şifre belirleyin.
      </p>
      <Suspense fallback={<p className="text-base text-zinc-700 dark:text-zinc-300">Yükleniyor...</p>}>
        <Guarded />
      </Suspense>
    </main>
  );
}
