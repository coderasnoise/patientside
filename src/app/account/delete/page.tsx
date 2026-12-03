import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DeleteAccountForm } from "@/components/account/delete-form";
import { AuthShell, linkClass } from "@/components/auth/ui";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Delete my account | Patientside" };

async function RequireSession() {
  let signedIn = false;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    signedIn = Boolean(data.user);
  } catch {
    signedIn = false;
  }
  if (!signedIn) redirect("/login?next=/account/delete");
  return <DeleteAccountForm />;
}

export default function DeleteAccountPage() {
  return (
    <AuthShell title="Delete my account">
      <p className="text-base text-zinc-800">
        This permanently deletes your account and personal details. It cannot be undone.
      </p>
      <section aria-labelledby="deleted-heading" className="flex flex-col gap-1">
        <h2 id="deleted-heading" className="text-base font-semibold text-zinc-900">
          What we delete
        </h2>
        <ul className="list-disc pl-5 text-base text-zinc-800">
          <li>Your name, e-mail address and phone number</li>
          <li>Details of any lawyer assigned to you</li>
          <li>Your sign-in account</li>
        </ul>
      </section>
      <section aria-labelledby="kept-heading" className="flex flex-col gap-1">
        <h2 id="kept-heading" className="text-base font-semibold text-zinc-900">
          What we keep
        </h2>
        <ul className="list-disc pl-5 text-base text-zinc-800">
          <li>Payment and invoice records, which we must keep for accounting. They no longer show who you are.</li>
          <li>Records of the consents you gave, as legal proof.</li>
        </ul>
      </section>
      <Suspense fallback={<p className="text-base text-zinc-800">Loading...</p>}>
        <RequireSession />
      </Suspense>
      <p className="text-base text-zinc-800">
        <Link href="/account" className={linkClass}>
          Cancel and go back
        </Link>
      </p>
    </AuthShell>
  );
}
