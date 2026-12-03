"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { resendPhoneCodeAction, verifyPhoneCodeAction } from "@/app/account/phone/verify/actions";
import { FormMessage, buttonClass, inputClass, linkClass, secondaryButtonClass } from "@/components/auth/ui";

export function VerifyForm({ maskedPhone }: { maskedPhone: string }) {
  const [state, action, pending] = useActionState(verifyPhoneCodeAction, undefined);
  const [resendState, resendAction, resendPending] = useActionState(resendPhoneCodeAction, undefined);
  // Show the result of whichever form was submitted last, so a stale "wrong code"
  // error does not hide the answer to "Resend code" (and the other way round).
  const [last, setLast] = useState<"verify" | "resend" | null>(null);
  const current = last === "resend" ? resendState : last === "verify" ? state : undefined;
  const message = current?.error;
  const info = current?.info;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-base text-zinc-800">
        We sent a 6-digit code on WhatsApp to <strong>{maskedPhone}</strong>.
      </p>
      {message ? <FormMessage kind="error">{message}</FormMessage> : null}
      {!message && info ? <FormMessage kind="info">{info}</FormMessage> : null}
      <form
        action={(formData) => {
          setLast("verify");
          action(formData);
        }}
        noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="code" className="text-sm font-medium text-zinc-900">
            Verification code
          </label>
          <input
            id="code"
            name="code"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={6}
            required
            spellCheck={false}
            aria-invalid={last === "verify" && state?.error ? true : undefined}
            aria-describedby="code-hint"
            className={`${inputClass} tracking-widest`}
          />
          <p id="code-hint" className="text-sm text-zinc-700">
            The code is valid for 10 minutes.
          </p>
        </div>
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Verifying..." : "Verify"}
        </button>
      </form>
      <form
        action={() => {
          setLast("resend");
          resendAction();
        }}
        className="flex flex-col gap-3">
        <button type="submit" disabled={resendPending} className={secondaryButtonClass}>
          {resendPending ? "Sending..." : "Resend code"}
        </button>
      </form>
      <p className="text-base text-zinc-800">
        <Link href="/account/phone" className={linkClass}>
          Use a different number
        </Link>
      </p>
    </div>
  );
}
