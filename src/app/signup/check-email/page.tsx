import Link from "next/link";
import { Suspense } from "react";
import { AuthShell, linkClass } from "@/components/auth/ui";

export const metadata = { title: "Check your email | Patientside" };

async function Address({ searchParams }: { searchParams: Promise<{ email?: string | string[] }> }) {
  const { email } = await searchParams;
  const value = typeof email === "string" ? email : undefined;
  return value ? <strong className="break-all">{value}</strong> : <>your email address</>;
}

export default function CheckEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  return (
    <AuthShell title="Check your email">
      <p className="text-base text-zinc-800">
        We sent a confirmation email to{" "}
        <Suspense fallback="your email address">
          <Address searchParams={searchParams} />
        </Suspense>
        . Open it and follow the link to confirm your account. You can log in once your email is
        confirmed.
      </p>
      <p className="text-sm text-zinc-800">
        Nothing arrived after a few minutes? Check your spam folder, then try to{" "}
        <Link href="/login" className={linkClass}>
          log in
        </Link>{" "}
        to request a new confirmation email.
      </p>
    </AuthShell>
  );
}
