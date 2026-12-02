/** Masks an E.164 number except the last 3 digits, e.g. +44•••••••123. */
export function maskPhone(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  if (digits.length <= 3) return e164;
  const keep = digits.slice(-3);
  const country = e164.startsWith("+") ? "+" : "";
  return `${country}${"•".repeat(digits.length - 3)}${keep}`;
}
