import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { isStaffMfaRequired } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { decideMfaStep, type Aal, type MfaStep } from "./mfa";
import { decideStaffAccess, isStaffRole, type StaffAccess, type StaffRole } from "./access";

export type StaffContext = {
  userId: string;
  email: string;
  fullName: string | null;
  role: StaffRole;
  active: boolean;
};

type Loaded = { hasSession: boolean; staff: StaffContext | null };

// Reads the signed-in user (validated with Supabase, not just the cookie) and
// their own staff row. RLS 'staff_select_own' lets every user read only their own row.
const load = cache(async (): Promise<Loaded> => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return { hasSession: false, staff: null };
    const { data: row } = await supabase
      .from("staff")
      .select("full_name, role, active")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!row || !isStaffRole(row.role)) return { hasSession: true, staff: null };
    return {
      hasSession: true,
      staff: {
        userId: user.id,
        email: user.email ?? "",
        fullName: row.full_name ?? null,
        role: row.role,
        active: Boolean(row.active),
      },
    };
  } catch {
    // Fail closed: Supabase unreachable or env missing means no access.
    return { hasSession: false, staff: null };
  }
});

export async function getStaffContext(): Promise<StaffContext | null> {
  return (await load()).staff;
}

export type MfaStatus = {
  aal: Aal;
  nextAal: Aal;
  // null = the lookup failed (unknown).
  hasVerifiedFactor: boolean | null;
  factorId: string | null;
};

function toAal(level: string | null): Aal {
  return level === "aal1" || level === "aal2" ? level : null;
}

const UNKNOWN_MFA: MfaStatus = { aal: null, nextAal: null, hasVerifiedFactor: null, factorId: null };

// Assurance level of the current session plus whether a verified TOTP factor exists. Never throws.
// Server-validated: the session was just checked with getUser(); the factor list comes from Supabase Auth.
export const getMfaStatus = cache(async (): Promise<MfaStatus> => {
  try {
    const supabase = await createClient();
    const { data: aalData, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !aalData) return UNKNOWN_MFA;
    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
    // `totp` holds only VERIFIED totp factors.
    const verified = factorsError ? null : (factors?.totp ?? []);
    return {
      aal: toAal(aalData.currentLevel),
      nextAal: toAal(aalData.nextLevel),
      hasVerifiedFactor: verified === null ? null : verified.length > 0,
      factorId: verified?.[0]?.id ?? null,
    };
  } catch {
    return UNKNOWN_MFA;
  }
});

// The second factor step for the current session. 'ok' | 'enroll' | 'challenge'. Fails closed (when the flag is on)
// because decideMfaStep treats unknown values as 'challenge'.
async function mfaStep(path?: string): Promise<MfaStep> {
  const enforced = isStaffMfaRequired();
  const status = await getMfaStatus();
  return decideMfaStep({ ...status, enforced, path });
}

function mfaRedirect(step: MfaStep, next: string): void {
  if (step === "enroll") redirect("/panel/guvenlik?bildirim=zorunlu");
  if (step === "challenge") redirect(`/panel/mfa-dogrula?next=${encodeURIComponent(next)}`);
}

export type GuardOptions = {
  // The page being guarded, so the MFA step can be skipped on /panel/guvenlik and /panel/mfa-dogrula.
  path?: string;
  // Where to return after the code was entered (default /panel).
  next?: string;
  // Only the panel layout sets this: its frame (menu) holds no data, and every page and action calls
  // requireStaff()/requireAdmin() itself, which DO enforce the second factor. Needed so /panel/guvenlik can render.
  skipMfa?: boolean;
};

async function guard(adminOnly: boolean, options: GuardOptions): Promise<StaffContext> {
  const { hasSession, staff } = await load();
  const decision = decideStaffAccess(hasSession, staff, { adminOnly });
  if (decision === "login") redirect("/login?next=/panel");
  if (decision !== "ok" || !staff) notFound();
  if (!options.skipMfa) mfaRedirect(await mfaStep(options.path), options.next ?? "/panel");
  return staff;
}

// Signed-in, ACTIVE staff member (admin or employee). Never rely on the proxy alone.
// With REQUIRE_STAFF_MFA=true (or once the member enrolled a factor) it also needs an aal2 session: it redirects to
// /panel/mfa-dogrula or /panel/guvenlik.
export async function requireStaff(options: GuardOptions = {}): Promise<StaffContext> {
  return guard(false, options);
}

// Active admin; employees get a 404.
export async function requireAdmin(options: GuardOptions = {}): Promise<StaffContext> {
  return guard(true, options);
}

// For route handlers, where redirect()/notFound() are not appropriate: the same decision, returned as data.
// 'login' -> answer 401; 'forbidden' / 'admin_required' -> answer 404 (never reveal that the route exists);
// 'mfa_required' (an admin whose session lacks the second factor) -> answer 403.
export async function getAdminAccess(): Promise<StaffAccess | "mfa_required"> {
  const { hasSession, staff } = await load();
  const decision = decideStaffAccess(hasSession, staff, { adminOnly: true });
  if (decision !== "ok") return decision;
  return (await mfaStep()) === "ok" ? "ok" : "mfa_required";
}

// The same for any active staff member (admin or employee).
export async function getStaffAccess(): Promise<StaffAccess | "mfa_required"> {
  const { hasSession, staff } = await load();
  const decision = decideStaffAccess(hasSession, staff, { adminOnly: false });
  if (decision !== "ok") return decision;
  return (await mfaStep()) === "ok" ? "ok" : "mfa_required";
}

// Used right after sign-in to pick the landing page.
export async function isActiveStaffUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("staff")
    .select("active")
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data?.active);
}
