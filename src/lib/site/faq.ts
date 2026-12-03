// FAQ content, static and in English. Every statement here must stay within the approved service facts;
// see docs/site-copy-todo.md for wording that still needs the owner's or lawyer's confirmation.

export type FaqItem = { id: string; question: string; answer: string };

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "what-we-do",
    question: "What exactly do you do?",
    answer:
      "We are an independent, paid consultancy for people abroad who are considering a clinic. We listen to your concerns, tell you which questions to ask the clinic and what to check, and, in packages that include a lawyer, connect you with a lawyer.",
  },
  {
    id: "clinic-recommendations",
    question: "Do you recommend clinics?",
    answer:
      "No. We do not recommend or rank clinics. We help you prepare the right questions and checks so that you can decide for yourself.",
  },
  {
    id: "clinic-links",
    question: "Are you linked to, or paid by, any clinic?",
    answer:
      "No. We are not tied to any clinic. We take no commission and no referral fee from any clinic. Our only income is the consulting fee that you pay us.",
  },
  {
    id: "no-refunds",
    question: "Why are payments non-refundable?",
    answer:
      "Our service starts immediately after payment, so payments are non-refundable. Before you pay, we ask you to confirm that you understand this.",
  },
  {
    id: "reply-time",
    question: "How fast will you reply?",
    answer:
      "We message you on WhatsApp within 24 hours of your payment, on any day of the week.",
  },
  {
    id: "payment",
    question: "How does payment and currency work?",
    answer:
      "Prices are shown in GBP, EUR or TRY and you pay by card through iyzico. We suggest a currency based on your location, and you can change it on the packages page. The packages and prices shown on the site are the ones that apply.",
  },
  {
    id: "your-data",
    question: "What data do you keep, and how can I delete my account?",
    answer:
      "We keep the details you give us so that we can provide the service. You can delete your account and personal details yourself from your account page. Payment records are kept for accounting. Our Privacy Policy explains the details.",
  },
  {
    id: "lawyer-packages",
    question: "What does a package with a lawyer include?",
    answer:
      "In packages that include a lawyer, we connect you with a lawyer. The package description on the packages page shows what each package includes.",
  },
  {
    id: "medical-advice",
    question: "Is this medical advice?",
    answer:
      "No. We do not provide medical or treatment advice, and we do not recommend clinics. For medical questions, speak to a qualified medical professional.",
  },
];

// FAQPage structured data built from the same list that the page renders.
export function buildFaqJsonLd(items: readonly FaqItem[]): {
  "@context": "https://schema.org";
  "@type": "FAQPage";
  mainEntity: { "@type": "Question"; name: string; acceptedAnswer: { "@type": "Answer"; text: string } }[];
} {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

// JSON for a <script type="application/ld+json"> tag. '<' is escaped so that text can never close the tag.
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
