export type FieldErrors = { email?: string; password?: string };

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
export const PASSWORD_MIN_LENGTH = 10;

export function validateEmail(value: string): string | undefined {
  const email = value.trim();
  if (email === "") return "Enter your email address.";
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return "Enter a valid email address, for example name@example.com.";
  }
  return undefined;
}

export type PasswordProblem = "empty" | "too_short" | "no_letter" | "no_digit";

// The rules live here once; validatePassword (English) and the Turkish staff
// panel both map the problem code to their own wording.
export function passwordProblem(value: string): PasswordProblem | undefined {
  if (value === "") return "empty";
  if (value.length < PASSWORD_MIN_LENGTH) return "too_short";
  if (!/\p{L}/u.test(value)) return "no_letter";
  if (!/\d/.test(value)) return "no_digit";
  return undefined;
}

export function validatePassword(value: string): string | undefined {
  switch (passwordProblem(value)) {
    case "empty":
      return "Enter a password.";
    case "too_short":
      return `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`;
    case "no_letter":
      return "Password must contain at least one letter.";
    case "no_digit":
      return "Password must contain at least one digit.";
    default:
      return undefined;
  }
}

export function validateSignUp(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  const emailError = validateEmail(email);
  const passwordError = validatePassword(password);
  if (emailError) errors.email = emailError;
  if (passwordError) errors.password = passwordError;
  return errors;
}

// Login only checks presence: existing passwords must never be rejected by
// the current policy, and error text must not hint at what is wrong.
export function validateLogIn(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (password === "") errors.password = "Enter your password.";
  return errors;
}
