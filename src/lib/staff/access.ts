export type StaffRole = "admin" | "employee";

export type StaffAccessRow = { role: StaffRole; active: boolean };

export type StaffAccess = "login" | "forbidden" | "ok" | "admin_required";

// The one place that decides who may see the panel. Pure, so it is unit tested.
//  - no session                      -> login
//  - no staff row / inactive staff   -> forbidden
//  - admin-only page, not an admin   -> admin_required
//  - otherwise                       -> ok
export function decideStaffAccess(
  hasSession: boolean,
  staff: StaffAccessRow | null | undefined,
  options: { adminOnly?: boolean } = {},
): StaffAccess {
  if (!hasSession) return "login";
  if (!staff || !staff.active) return "forbidden";
  if (options.adminOnly && staff.role !== "admin") return "admin_required";
  return "ok";
}

export function isStaffRole(value: unknown): value is StaffRole {
  return value === "admin" || value === "employee";
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Yönetici",
  employee: "Çalışan",
};

export function roleLabel(role: StaffRole): string {
  return ROLE_LABELS[role];
}
