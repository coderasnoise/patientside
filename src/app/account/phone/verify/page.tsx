import { AuthShell } from "@/components/auth/ui";

export const metadata = { title: "Enter your code | Patientside" };

// Placeholder: the verification form arrives in task 2.4. /account/* is
// already protected by the session check in src/proxy.ts.
export default function VerifyPhonePage() {
  return (
    <AuthShell title="Enter the 6-digit code">
      <p className="text-base text-zinc-800">
        We sent a code to your WhatsApp. Verification is not available yet; it arrives in a
        later update.
      </p>
    </AuthShell>
  );
}
