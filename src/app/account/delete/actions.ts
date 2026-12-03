"use server";

import { redirect } from "next/navigation";
import { DELETE_ERROR_MESSAGES, deleteOwnAccount, type DeleteAccountDeps } from "@/lib/account/delete";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { DeleteFormState } from "./form-state";

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

// Patient-requested deletion. The user id and e-mail always come from the validated session, never from the form.
// Wrong passwords are throttled by Supabase's own auth rate limits (429 is shown as "too many attempts").
export async function deleteAccountAction(_prev: DeleteFormState, formData: FormData): Promise<DeleteFormState> {
  const confirmation = text(formData, "confirmation");
  const password = text(formData, "password");

  const supabase = await createClient().catch(() => null);
  if (!supabase) return { formError: DELETE_ERROR_MESSAGES.error };
  const { data } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  const user = data.user;
  if (!user) redirect("/login");
  if (!user.email) return { formError: DELETE_ERROR_MESSAGES.error };

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return { formError: DELETE_ERROR_MESSAGES.error };
  }

  const deps: DeleteAccountDeps = {
    async isStaff(userId) {
      const { data: row, error } = await admin.from("staff").select("user_id").eq("user_id", userId).maybeSingle();
      if (error) throw new Error("staff lookup failed");
      return Boolean(row);
    },
    async verifyPassword(email, pw) {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (!error) return "ok";
      if (error.status === 429 || error.code === "over_request_rate_limit") return "rate_limited";
      if (error.code === "invalid_credentials" || error.status === 400) return "wrong";
      return "error";
    },
    async findContactId(userId) {
      const { data: row, error } = await admin.from("contacts").select("id").eq("user_id", userId).maybeSingle();
      if (error) throw new Error("contact lookup failed");
      return row?.id ?? null;
    },
    async anonymize(contactId) {
      const { data: res, error } = await admin.rpc("anonymize_contact", { p_contact_id: contactId });
      if (error) throw new Error("anonymize failed");
      const status = (res as { status?: unknown } | null)?.status;
      return { status: typeof status === "string" ? status : "unknown" };
    },
    async deleteAuthUser(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      return !error || error.status === 404 || error.code === "user_not_found" ? "deleted" : "failed";
    },
    async confirmAuthDeleted(userId) {
      await admin.rpc("confirm_auth_deletions", { p_user_ids: [userId] });
    },
  };

  const result = await deleteOwnAccount(deps, { userId: user.id, email: user.email, confirmation, password });
  if (!result.ok) {
    console.error("account deletion not completed:", result.reason);
    return { formError: DELETE_ERROR_MESSAGES[result.reason] };
  }

  try {
    await supabase.auth.signOut();
  } catch {
    // The auth user no longer exists, so the session is dead anyway.
  }
  redirect("/?account=deleted");
}
