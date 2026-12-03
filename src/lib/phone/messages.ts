import type { VerifyResult } from "./verification-types";

export const INVALID_CODE_FORMAT = "Enter the 6-digit code.";
export const GENERIC_VERIFY_ERROR = "We could not check the code. Please try again in a moment.";

export function formatWait(seconds: number): string {
  return seconds >= 120 ? `${Math.ceil(seconds / 60)} minutes` : `${seconds} seconds`;
}

export function rateLimitMessage(retryAfterSeconds: number): string {
  return `Please wait ${formatWait(retryAfterSeconds)} before requesting another code.`;
}

/** Friendly message for a non-ok verify result. Never reveals who owns a number. */
export function verifyMessage(r: Exclude<VerifyResult, { status: "ok" }>): string {
  switch (r.status) {
    case "wrong":
      if (r.remaining_attempts <= 0) return "Too many attempts. Request a new code.";
      return `That code is not correct. ${r.remaining_attempts} ${r.remaining_attempts === 1 ? "attempt" : "attempts"} left.`;
    case "locked":
      return "Too many attempts. Request a new code.";
    case "expired":
      return "That code has expired. Request a new code.";
    case "no_code":
      return "There is no active code. Request a new code.";
    case "phone_in_use":
      return "This number can't be used. Please contact support.";
    default:
      return GENERIC_VERIFY_ERROR;
  }
}

/** A code is exactly 6 digits (spaces are tolerated and removed). */
export function parseCodeInput(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.replace(/\s/g, "");
  return /^\d{6}$/.test(v) ? v : null;
}
