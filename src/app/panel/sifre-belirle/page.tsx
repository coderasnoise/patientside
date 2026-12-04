import { Suspense } from "react";
import { SetPasswordForm } from "@/components/panel/set-password-form";
import { PanelAuthShell } from "@/components/panel/ui";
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
    <PanelAuthShell title="Şifre belirle" intro="Hesabınızı kullanmaya başlamak için bir şifre belirleyin.">
      <Suspense fallback={<p className="text-base text-zinc-300">Yükleniyor...</p>}>
        <Guarded />
      </Suspense>
    </PanelAuthShell>
  );
}
