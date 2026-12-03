import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStaffRole, type StaffRole } from "./access";

export type TeamMember = {
  userId: string;
  fullName: string | null;
  email: string | null;
  role: StaffRole;
  active: boolean;
  // Has a verified two-factor (TOTP) factor. null = could not be read.
  mfaEnabled: boolean | null;
};

// Service role read of the user's factors (supabase.auth.admin.mfa.listFactors). Never throws; null = unknown.
async function hasVerifiedFactor(admin: SupabaseClient, userId: string): Promise<boolean | null> {
  try {
    const { data, error } = await admin.auth.admin.mfa.listFactors({ userId });
    if (error || !data) return null;
    return data.factors.some((f) => f.status === "verified");
  } catch {
    return null;
  }
}

// The staff table has no e-mail column; e-mails live in auth.users, which only
// the service role can read. Callers MUST have passed requireAdmin() first.
export async function listTeam(): Promise<TeamMember[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("staff")
    .select("user_id, full_name, role, active, created_at")
    .order("created_at", { ascending: true });
  if (error) throw error;

  const members = await Promise.all(
    (data ?? []).map(async (row): Promise<TeamMember | null> => {
      if (!isStaffRole(row.role)) return null;
      const { data: u } = await admin.auth.admin.getUserById(row.user_id);
      const mfaEnabled = await hasVerifiedFactor(admin, row.user_id);
      return {
        userId: row.user_id,
        fullName: row.full_name ?? null,
        email: u.user?.email ?? null,
        role: row.role,
        active: Boolean(row.active),
        mfaEnabled,
      };
    }),
  );
  return members.filter((m): m is TeamMember => m !== null);
}

const PER_PAGE = 200;
const MAX_PAGES = 25;

// supabase-js has no "get user by e-mail", so scan the (small) user list.
export async function findAuthUserIdByEmail(
  admin: SupabaseClient,
  email: string,
): Promise<string | null> {
  const wanted = email.trim().toLowerCase();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PER_PAGE });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (hit) return hit.id;
    if (data.users.length < PER_PAGE) return null;
  }
  return null;
}
