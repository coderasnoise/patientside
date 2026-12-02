import Link from "next/link";
import { SignupForm } from "@/components/auth/signup-form";
import { AuthShell, linkClass } from "@/components/auth/ui";

export const metadata = { title: "Create account | Patientside" };

export default function SignupPage() {
  return (
    <AuthShell title="Create your account">
      <SignupForm />
      <p className="text-sm text-zinc-800">
        Already have an account?{" "}
        <Link href="/login" className={linkClass}>
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
