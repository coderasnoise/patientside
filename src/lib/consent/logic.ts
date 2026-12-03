import { CONSENT_KINDS, CONSENT_TEXT_VERSION, type ConsentKind } from "./texts";

export const CONSENT_FRESH_MS = 30 * 60 * 1000;
export const REQUIRED_CONSENT_ERROR =
  "Please confirm that you understand the service starts immediately and payments are non-refundable.";

export type ConsentInput = Record<ConsentKind, boolean>;

export type ConsentValidation =
  | { ok: true; consents: ConsentInput }
  | { ok: false; fieldErrors: { no_refund_immediate_start: string } };

// Checkbox semantics: a checked box is submitted as "on", an unchecked one is absent.
const isChecked = (v: FormDataEntryValue | null) => v === "on";

export function validateConsentForm(formData: FormData): ConsentValidation {
  const consents = {
    no_refund_immediate_start: isChecked(formData.get("no_refund_immediate_start")),
    payment_followup: isChecked(formData.get("payment_followup")),
    service_messages: isChecked(formData.get("service_messages")),
  };
  if (!consents.no_refund_immediate_start) {
    return { ok: false, fieldErrors: { no_refund_immediate_start: REQUIRED_CONSENT_ERROR } };
  }
  return { ok: true, consents };
}

export type ConsentRow = {
  user_id: string;
  contact_id: string | null;
  kind: ConsentKind;
  granted: boolean;
  text_version: string;
  package_id: string;
  currency: string;
};

// One row per checkbox shown, including declined optional ones.
export function buildConsentRows(args: {
  userId: string;
  contactId: string | null;
  packageId: string;
  currency: string;
  consents: ConsentInput;
}): ConsentRow[] {
  return CONSENT_KINDS.map((kind) => ({
    user_id: args.userId,
    contact_id: args.contactId,
    kind,
    granted: args.consents[kind],
    text_version: CONSENT_TEXT_VERSION,
    package_id: args.packageId,
    currency: args.currency,
  }));
}

// Pure rule for the payment page: true when the checkbox-1 consent is recent enough.
export function isConsentFresh(latestGrantedAt: string | Date | null | undefined, nowMs: number = Date.now()): boolean {
  if (!latestGrantedAt) return false;
  const t = new Date(latestGrantedAt).getTime();
  if (Number.isNaN(t)) return false;
  const age = nowMs - t;
  return age >= 0 && age <= CONSENT_FRESH_MS;
}
