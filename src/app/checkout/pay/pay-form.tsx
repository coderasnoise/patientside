"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage, buttonClass, linkClass } from "@/components/auth/ui";
import { startPaymentAction, type PayState } from "./actions";

export function PayForm({ packageId, currency }: { packageId: string; currency: string }) {
  const [state, action, pending] = useActionState<PayState, FormData>(startPaymentAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="package" value={packageId} />
      <input type="hidden" name="currency" value={currency} />
      {state?.error ? (
        <div role="alert" className="flex flex-col gap-2">
          <FormMessage kind="error">{state.error}</FormMessage>
          <p className="text-base text-zinc-800">
            <Link href={`/checkout/pay?${new URLSearchParams({ package: packageId, currency })}`} className={linkClass}>
              Try again
            </Link>
          </p>
        </div>
      ) : null}
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Redirecting to secure payment..." : "Pay securely with iyzico"}
      </button>
    </form>
  );
}
