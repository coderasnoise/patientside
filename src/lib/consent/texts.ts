// The exact wording shown at checkout. Change the text => bump the version, so
// each consent_records row can be tied to the wording the patient saw.
export const CONSENT_TEXT_VERSION = "2026-12-draft-2";

export const CONSENT_KINDS = ["no_refund_immediate_start", "payment_followup", "service_messages"] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

export const CONSENT_TEXTS: Record<ConsentKind, { text: string; required: boolean }> = {
  no_refund_immediate_start: {
    text: "I understand that the service starts immediately after payment and that payments are non-refundable.",
    required: true,
  },
  payment_followup: {
    text: "You may contact me by WhatsApp or email if my payment is not completed.",
    required: false,
  },
  service_messages: {
    text: "You may send me messages about my service and ask me to review it afterwards (by WhatsApp).",
    required: false,
  },
};

// Shown under the checkboxes: the visitor is pointed to the full texts (pages are published by the owner
// in the panel; until then the links answer "not found"). Not a checkbox: it records no consent.
export const CHECKOUT_LEGAL_NOTE = {
  before: "Before you pay, please read our ",
  terms: { label: "Terms", href: "/p/terms" },
  between: " and ",
  privacy: { label: "Privacy Policy", href: "/p/privacy" },
  after: ".",
} as const;
