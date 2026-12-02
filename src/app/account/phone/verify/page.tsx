import { redirect } from "next/navigation";
import { Suspense } from "react";
import { VerifyForm } from "@/components/account/verify-form";
import { AuthShell } from "@/components/auth/ui";
import { maskPhone } from "@/lib/phone/mask";
import { getPendingPhone } from "@/lib/phone/verification";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Enter your code | Patientside" };

// /account/* is also protected by the session check in src/proxy.ts.
async function VerifyContent() {
  let userId: string | undefined;
  let phone: string | null = null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id;
    if (userId) phone = await getPendingPhone(userId);
  } catch {
    userId = undefined;
  }
  if (!userId) redirect("/login");
  if (!phone) redirect("/account/phone");
  return <VerifyForm maskedPhone={maskPhone(phone)} />;
}

export default function VerifyPhonePage() {
  return (
    <AuthShell title="Enter the 6-digit code">
      <Suspense fallback={<p className="text-base text-zinc-800">Loading...</p>}>
        <VerifyContent />
      </Suspense>
    </AuthShell>
  );
}
