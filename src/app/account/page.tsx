import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { logOut } from "@/app/auth/actions";
import { AuthShell, FormMessage, linkClass, secondaryButtonClass } from "@/components/auth/ui";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Account | Patientside" };

async function AccountDetails({ phoneVerified }: { phoneVerified: boolean }) {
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
      {phoneVerified ? <FormMessage kind="info">Phone verified</FormMessage> : null}
      <p className="text-base text-zinc-800">
        Signed in as <strong className="break-all">{email}</strong>
      </p>
      <p className="text-base text-zinc-800">
        <Link href="/packages" className={linkClass}>
          View packages
        </Link>
      </p>
      <p className="text-base text-zinc-800">
        <Link href="/account/delete" className={linkClass}>
          Delete my account
        </Link>
      </p>
      <form action={logOut}>
        <button type="submit" className={secondaryButtonClass}>
          Log out
        </button>
      </form>
    </>
  );
}

async function AccountContent({
  searchParams,
}: {
  searchParams: Promise<{ phone?: string | string[] }>;
}) {
  const { phone } = await searchParams;
  return <AccountDetails phoneVerified={phone === "verified"} />;
}

export default function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ phone?: string | string[] }>;
}) {
  return (
    <AuthShell title="Your account">
      <Suspense fallback={<p className="text-base text-zinc-800">Loading...</p>}>
        <AccountContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
