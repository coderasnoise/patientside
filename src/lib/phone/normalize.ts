import { parsePhoneNumberFromString } from "libphonenumber-js/max";

export type PhoneResult = { ok: true; e164: string } | { ok: false; error: string };

export const PHONE_REQUIRED = "Enter your WhatsApp phone number.";
export const PHONE_NEEDS_COUNTRY_CODE =
  "Start with the country code, for example +44 7400 123456.";
export const PHONE_INVALID = "Enter a valid phone number, including the country code.";

/**
 * Parses an international phone number and normalises it to E.164
 * (`+<digits>`). The country code is mandatory: no default country is applied.
 */
export function normalizePhone(input: string): PhoneResult {
  const value = input.trim();
  if (value === "") return { ok: false, error: PHONE_REQUIRED };
  if (value.length > 40) return { ok: false, error: PHONE_INVALID };
  if (!value.startsWith("+")) return { ok: false, error: PHONE_NEEDS_COUNTRY_CODE };
  // Only digits and common separators are allowed after the plus sign.
  if (!/^\+[\d\s\-().]+$/.test(value)) return { ok: false, error: PHONE_INVALID };
  const parsed = parsePhoneNumberFromString(value);
  if (!parsed || !parsed.isValid()) return { ok: false, error: PHONE_INVALID };
  // Same shape as the contacts.phone_e164 check constraint.
  if (!/^\+[1-9][0-9]{6,14}$/.test(parsed.number)) return { ok: false, error: PHONE_INVALID };
  return { ok: true, e164: parsed.number };
}
