import { redirect } from "next/navigation";
import { Suspense } from "react";
import { logOut } from "@/app/auth/actions";
import { AuthShell, secondaryButtonClass } from "@/components/auth/ui";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Account | Patientside" };

async function AccountDetails() {
  let email: string | undefined;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    email = data.user?.email ?? undefined;
  } catch {
    email = undefined;
  }
  if (!email) redirect("/login");
  return (
    <>
      <p className="text-base text-zinc-800">
        Signed in as <strong className="break-all">{email}</strong>
      </p>
      <form action={logOut}>
        <button type="submit" className={secondaryButtonClass}>
          Log out
        </button>
      </form>
    </>
  );
}

export default function AccountPage() {
  return (
    <AuthShell title="Your account">
      <Suspense fallback={<p className="text-base text-zinc-800">Loading...</p>}>
        <AccountDetails />
      </Suspense>
    </AuthShell>
  );
}
