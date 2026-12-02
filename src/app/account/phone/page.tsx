import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PhoneForm } from "@/components/account/phone-form";
import { AuthShell } from "@/components/auth/ui";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Phone number | Patientside" };

async function RequireSession() {
  let signedIn = false;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    signedIn = Boolean(data.user);
  } catch {
    signedIn = false;
  }
  if (!signedIn) redirect("/login");
  return <PhoneForm />;
}

export default function PhonePage() {
  return (
    <AuthShell title="Your phone number">
      <p className="text-base text-zinc-800">
        We will send a 6-digit code to this number on WhatsApp.
      </p>
      <Suspense fallback={<p className="text-base text-zinc-800">Loading...</p>}>
        <RequireSession />
      </Suspense>
    </AuthShell>
  );
}
