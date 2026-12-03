// Decision logic of "delete my account" (task 4.10), free of Next.js and Supabase so it can be tested with fakes.
// ORDER MATTERS: (1) refuse staff, (2) verify the password, (3) anonymize the contact in the database,
// (4) delete the auth user. Nothing is deleted unless the password was verified first.

export const DELETE_CONFIRM_WORD = "DELETE";

export type DeleteAccountDeps = {
  /** True when the user has a staff row (active or not): staff must be removed by an admin. Throws on failure. */
  isStaff(userId: string): Promise<boolean>;
  /** Re-checks the password with signInWithPassword. */
  verifyPassword(email: string, password: string): Promise<"ok" | "wrong" | "rate_limited" | "error">;
  /** The user's contact id, or null when they never had a contact. */
  findContactId(userId: string): Promise<string | null>;
  /** anonymize_contact; status as returned by the database. */
  anonymize(contactId: string): Promise<{ status: string }>;
  /** auth.admin.deleteUser; 'not found' counts as deleted. */
  deleteAuthUser(userId: string): Promise<"deleted" | "failed">;
  /** Removes the id from the pending queue after a successful auth deletion. Best effort. */
  confirmAuthDeleted(userId: string): Promise<void>;
};

export type DeleteAccountInput = {
  userId: string;
  email: string;
  confirmation: string;
  password: string;
};

export type DeleteAccountResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "confirmation"
        | "password_missing"
        | "staff"
        | "wrong_password"
        | "rate_limited"
        | "error"
        | "auth_delete_failed";
    };

export async function deleteOwnAccount(deps: DeleteAccountDeps, input: DeleteAccountInput): Promise<DeleteAccountResult> {
  if (input.confirmation.trim() !== DELETE_CONFIRM_WORD) return { ok: false, reason: "confirmation" };
  if (input.password === "") return { ok: false, reason: "password_missing" };

  try {
    if (await deps.isStaff(input.userId)) return { ok: false, reason: "staff" };

    const check = await deps.verifyPassword(input.email, input.password);
    if (check === "wrong") return { ok: false, reason: "wrong_password" };
    if (check === "rate_limited") return { ok: false, reason: "rate_limited" };
    if (check !== "ok") return { ok: false, reason: "error" };

    const contactId = await deps.findContactId(input.userId);
    if (contactId) {
      // 'is_staff' must never happen here (checked above), but anything but a completed anonymization stops us.
      const res = await deps.anonymize(contactId);
      if (res.status !== "anonymized" && res.status !== "already_anonymized") return { ok: false, reason: "error" };
    }
  } catch {
    return { ok: false, reason: "error" };
  }

  // Personal data is gone. If this step fails the user can simply try again (no contact is left, the auth user is
  // deleted on the retry) and the id also waits in the database queue for the daily job.
  try {
    if ((await deps.deleteAuthUser(input.userId)) !== "deleted") return { ok: false, reason: "auth_delete_failed" };
  } catch {
    return { ok: false, reason: "auth_delete_failed" };
  }
  try {
    await deps.confirmAuthDeleted(input.userId);
  } catch {
    // The row stays queued; the daily job treats 'not found' as done.
  }
  return { ok: true };
}

export const DELETE_ERROR_MESSAGES: Record<Exclude<DeleteAccountResult, { ok: true }>["reason"], string> = {
  confirmation: `Please type ${DELETE_CONFIRM_WORD} in capital letters to confirm.`,
  password_missing: "Please enter your current password.",
  staff: "This is a staff account. Staff accounts can only be removed by an administrator.",
  wrong_password: "That password is not correct. Nothing has been deleted.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again. Nothing has been deleted.",
  error: "Something went wrong and nothing has been deleted. Please try again in a moment.",
  auth_delete_failed:
    "Your personal details have been removed, but we could not close your sign-in yet. Please try again; your details are already gone.",
};
