// Maps errors raised by the staff_guard trigger (supabase/migrations/…0700_staff_guard.sql)
// and RLS to plain Turkish messages.
export const STAFF_GENERIC_ERROR = "İşlem yapılamadı. Biraz sonra tekrar deneyin.";
export const LAST_ADMIN_MESSAGE =
  "Son aktif yöneticiyi kaldıramazsınız. Önce başka bir yönetici ekleyin.";
export const OWN_ROLE_MESSAGE =
  "Kendi rolünüzü değiştiremez veya kendinizi pasif yapamazsınız. Bunu başka bir yönetici yapmalı.";

type DbError = { code?: string; message?: string; hint?: string | null } | null | undefined;

export function staffDbErrorMessage(error: DbError): string {
  if (!error) return STAFF_GENERIC_ERROR;
  const text = `${error.hint ?? ""} ${error.message ?? ""}`;
  if (/last_active_admin|last active admin/i.test(text)) return LAST_ADMIN_MESSAGE;
  if (/own_role_change|change their own role/i.test(text)) return OWN_ROLE_MESSAGE;
  if (error.code === "42501") return "Bu işlem için yetkiniz yok.";
  return STAFF_GENERIC_ERROR;
}
