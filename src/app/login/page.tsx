import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { AuthShell, linkClass } from "@/components/auth/ui";

export const metadata = { title: "Log in | Patientside" };

async function Form({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const { error } = await searchParams;
  const notice =
    error === "confirm_failed"
      ? "That confirmation link is invalid or has expired. Log in to request a new one."
      : undefined;
  return <LoginForm notice={notice} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  return (
    <AuthShell title="Log in">
      <Suspense fallback={<LoginForm />}>
        <Form searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-zinc-800">
        New here?{" "}
        <Link href="/signup" className={linkClass}>
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
