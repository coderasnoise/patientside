import { EMAIL_PATTERN, passwordProblem, type PasswordProblem } from "@/lib/auth/validation";
import { isStaffRole, type StaffRole } from "./access";

export type AddStaffInput = { fullName: string; email: string; role: StaffRole };
export type AddStaffErrors = { fullName?: string; email?: string; role?: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function validateAddStaff(raw: { fullName: string; email: string; role: string }):
  | { ok: true; value: AddStaffInput }
  | { ok: false; errors: AddStaffErrors } {
  const errors: AddStaffErrors = {};
  const fullName = raw.fullName.trim().replace(/\s+/g, " ");
  const email = raw.email.trim();

  if (fullName === "") errors.fullName = "Ad soyad girin.";
  else if (fullName.length > 100) errors.fullName = "Ad soyad en fazla 100 karakter olabilir.";

  if (email === "") errors.email = "E-posta adresini girin.";
  else if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = "Geçerli bir e-posta adresi girin. Örnek: ad@ornek.com";
  }

  if (!isStaffRole(raw.role)) errors.role = "Rol seçin.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { fullName, email, role: raw.role as StaffRole } };
}

export function validateRoleChange(
  userId: string,
  role: string,
): { ok: true; value: { userId: string; role: StaffRole } } | { ok: false; error: string } {
  if (!isUuid(userId)) return { ok: false, error: "Çalışan bulunamadı." };
  if (!isStaffRole(role)) return { ok: false, error: "Geçerli bir rol seçin." };
  return { ok: true, value: { userId, role } };
}

export function validateActiveChange(
  userId: string,
  active: string,
): { ok: true; value: { userId: string; active: boolean } } | { ok: false; error: string } {
  if (!isUuid(userId)) return { ok: false, error: "Çalışan bulunamadı." };
  if (active !== "true" && active !== "false") return { ok: false, error: "Geçersiz işlem." };
  return { ok: true, value: { userId, active: active === "true" } };
}

const PASSWORD_MESSAGES: Record<PasswordProblem, string> = {
  empty: "Şifre girin.",
  too_short: "Şifre en az 10 karakter olmalı.",
  no_letter: "Şifre en az bir harf içermeli.",
  no_digit: "Şifre en az bir rakam içermeli.",
};

// Same rules as src/lib/auth/validation.ts, Turkish wording.
export function validateStaffPassword(password: string, confirm: string): string | undefined {
  const problem = passwordProblem(password);
  if (problem) return PASSWORD_MESSAGES[problem];
  if (password !== confirm) return "Şifreler aynı değil.";
  return undefined;
}
