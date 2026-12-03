import { describe, expect, it } from "vitest";
import {
  SIGNUP_EMAIL_REJECTED,
  SIGNUP_GENERIC_ERROR,
  SIGNUP_RATE_LIMITED,
  SIGNUP_WEAK_PASSWORD,
  signUpErrorState,
} from "./signup-errors";

const email = "a@b.co";

describe("signUpErrorState", () => {
  it("returns undefined on success (also for already-registered addresses)", () => {
    expect(signUpErrorState(null, email)).toBeUndefined();
    expect(signUpErrorState(undefined, email)).toBeUndefined();
  });

  it("maps rate limits", () => {
    expect(signUpErrorState({ status: 429 }, email)).toEqual({ formError: SIGNUP_RATE_LIMITED, email });
    expect(signUpErrorState({ code: "over_email_send_rate_limit", status: 400 }, email)?.formError).toBe(
      SIGNUP_RATE_LIMITED,
    );
  });

  it("maps a rejected email address to the email field", () => {
    expect(signUpErrorState({ code: "email_address_invalid", status: 400 }, email)).toEqual({
      fieldErrors: { email: SIGNUP_EMAIL_REJECTED },
      email,
    });
  });

  it("maps a weak password to the password field", () => {
    expect(signUpErrorState({ code: "weak_password", status: 422 }, email)?.fieldErrors?.password).toBe(
      SIGNUP_WEAK_PASSWORD,
    );
  });

  it("falls back to a generic error (e.g. email could not be sent)", () => {
    expect(signUpErrorState({ code: "unexpected_failure", status: 500 }, email)).toEqual({
      formError: SIGNUP_GENERIC_ERROR,
      email,
    });
  });
});
