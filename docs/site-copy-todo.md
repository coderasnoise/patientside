# Site copy: claims awaiting confirmation

Every legal or business statement on the public site (home, packages, FAQ, footer, checkout note) that the owner or the lawyer must confirm. Keep this the single list; add a line whenever copy is added.
The approved service facts (independent paid consultancy, no clinic ties or commission, no medical advice or clinic recommendations, service starts immediately and payments are non-refundable, WhatsApp within 24 hours of payment any day, GBP/EUR/TRY by card via iyzico) were used as given.

1. "We do not promise outcomes" (home, "What we never do"): confirm the owner wants this commitment stated publicly.
2. "Our income comes only from the consulting fee you pay us" (home) and "We take no commission and no referral fee from any clinic" (home, FAQ): confirm exact wording, including whether any other income (for example from lawyers) exists.
3. "We message you on WhatsApp within 24 hours of payment, on any day": confirm this is a commitment (SLA) the business can keep, and whether it should say "message you" or "start".
4. "The service starts immediately after payment and payments are non-refundable": lawyer to check this against consumer law (UK, EU, Turkey: right of withdrawal for distance contracts, KVKK/6502 rules), and the consent wording at checkout (`src/lib/consent/texts.ts`, version 2026-12-draft-2).
5. "In packages that include a lawyer, we connect you with a lawyer" (home, FAQ): confirm who pays the lawyer, whether we are a law firm (we say nothing), what the lawyer's scope is, and add any required disclosure about the relationship with the lawyer.
6. "You can delete your account and personal details yourself; payment records are kept for accounting" (FAQ, delete notice): confirm with the lawyer after the retention periods are decided (task 4.10).
7. "We keep the details you give us so that we can provide the service" (FAQ): replace with the real privacy policy summary once written.
8. "We suggest a currency based on your location" (FAQ): confirm this is acceptable under the privacy policy (country taken from the request headers, nothing stored).
9. "We help you prepare questions and checks so that you can decide for yourself" and "For medical questions, speak to a qualified medical professional" (FAQ): confirm tone and that it is not read as a medical or legal recommendation.
10. Footer disclaimer "We do not provide medical advice or clinic recommendations": confirm the final wording (and whether a Turkish/legal equivalent is needed).
11. Company details (name, address, registration number, support e-mail) are hidden until the environment variables are set; required footer content for the selling country (distance sales law, e.g. trade name, address, contact) to be confirmed by the lawyer.
12. Cookie banner text ("strictly necessary cookies ... analytics and marketing stay off unless you allow them"): align with the final cookie policy.
13. Brand name "Patientside" is a working name; the site never says "we have clients/experience/results" and shows no team, testimonials, ratings, logos or statistics by design.
14. Legal pages (Terms, Privacy, Cookies, Distance sales) are DRAFT outlines only (`supabase/seed/draft_legal_pages.sql`); the lawyer writes the text.
