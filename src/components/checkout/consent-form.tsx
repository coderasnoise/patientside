"use client";

import { useActionState } from "react";
import { recordConsentsAction } from "@/app/checkout/actions";
import { FormMessage, buttonClass, linkClass } from "@/components/auth/ui";
import { CHECKOUT_LEGAL_NOTE, CONSENT_TEXTS, type ConsentKind } from "@/lib/consent/texts";

function Checkbox({
  kind,
  checked,
  error,
}: {
  kind: ConsentKind;
  checked?: boolean;
  error?: string;
}) {
  const { text, required } = CONSENT_TEXTS[kind];
  const errorId = `${kind}-error`;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-3">
        <input
          id={kind}
          name={kind}
          type="checkbox"
          defaultChecked={checked}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="mt-1 size-5 shrink-0 rounded border-control-border accent-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
        />
        <label htmlFor={kind} className="text-base text-foreground">
          {text}
          {required ? <span className="text-muted-foreground"> (required)</span> : <span className="text-muted-foreground"> (optional)</span>}
        </label>
      </div>
      {error ? (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ConsentForm({ packageId, currency }: { packageId: string; currency: string }) {
  const [state, action, pending] = useActionState(recordConsentsAction, undefined);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {state?.formError ? <FormMessage kind="error">{state.formError}</FormMessage> : null}
      <input type="hidden" name="package" value={packageId} />
      <input type="hidden" name="currency" value={currency} />
      <Checkbox kind="no_refund_immediate_start" error={state?.fieldErrors?.no_refund_immediate_start} />
      <Checkbox kind="payment_followup" checked={state?.values?.payment_followup} />
      <Checkbox kind="service_messages" checked={state?.values?.service_messages} />
      <p className="text-sm text-muted-foreground">
        {CHECKOUT_LEGAL_NOTE.before}
        <a href={CHECKOUT_LEGAL_NOTE.terms.href} target="_blank" rel="noopener" className={linkClass}>
          {CHECKOUT_LEGAL_NOTE.terms.label}
        </a>
        {CHECKOUT_LEGAL_NOTE.between}
        <a href={CHECKOUT_LEGAL_NOTE.privacy.href} target="_blank" rel="noopener" className={linkClass}>
          {CHECKOUT_LEGAL_NOTE.privacy.label}
        </a>
        {CHECKOUT_LEGAL_NOTE.after}
      </p>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Please wait..." : "Continue to payment"}
      </button>
    </form>
  );
}
