import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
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

async function guard(adminOnly: boolean): Promise<StaffContext> {
  const { hasSession, staff } = await load();
  const decision = decideStaffAccess(hasSession, staff, { adminOnly });
  if (decision === "login") redirect("/login?next=/panel");
  if (decision !== "ok" || !staff) notFound();
  return staff;
}

// Signed-in, ACTIVE staff member (admin or employee). Never rely on the proxy alone.
export async function requireStaff(): Promise<StaffContext> {
  return guard(false);
}

// Active admin; employees get a 404.
export async function requireAdmin(): Promise<StaffContext> {
  return guard(true);
}

// For route handlers, where redirect()/notFound() are not appropriate: the same decision, returned as data.
// 'login' -> answer 401; 'forbidden' / 'admin_required' -> answer 404 (never reveal that the route exists).
export async function getAdminAccess(): Promise<StaffAccess> {
  const { hasSession, staff } = await load();
  return decideStaffAccess(hasSession, staff, { adminOnly: true });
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
