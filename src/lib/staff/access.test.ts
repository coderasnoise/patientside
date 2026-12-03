import { describe, expect, it } from "vitest";
import { decideStaffAccess, roleLabel } from "./access";

const admin = { role: "admin", active: true } as const;
const employee = { role: "employee", active: true } as const;

describe("decideStaffAccess", () => {
  it("sends visitors without a session to login", () => {
    expect(decideStaffAccess(false, null)).toBe("login");
    expect(decideStaffAccess(false, admin)).toBe("login");
    expect(decideStaffAccess(false, undefined, { adminOnly: true })).toBe("login");
  });
  it("forbids signed-in users that are not staff", () => {
    expect(decideStaffAccess(true, null)).toBe("forbidden");
    expect(decideStaffAccess(true, undefined)).toBe("forbidden");
    expect(decideStaffAccess(true, null, { adminOnly: true })).toBe("forbidden");
  });
  it("forbids inactive staff, even admins", () => {
    expect(decideStaffAccess(true, { role: "admin", active: false })).toBe("forbidden");
    expect(decideStaffAccess(true, { role: "employee", active: false })).toBe("forbidden");
    expect(decideStaffAccess(true, { role: "admin", active: false }, { adminOnly: true })).toBe("forbidden");
  });
  it("lets active staff in", () => {
    expect(decideStaffAccess(true, employee)).toBe("ok");
    expect(decideStaffAccess(true, admin)).toBe("ok");
  });
  it("requires an admin for admin-only pages", () => {
    expect(decideStaffAccess(true, employee, { adminOnly: true })).toBe("admin_required");
    expect(decideStaffAccess(true, admin, { adminOnly: true })).toBe("ok");
  });
});

describe("roleLabel", () => {
  it("uses Turkish labels", () => {
    expect(roleLabel("admin")).toBe("Yönetici");
    expect(roleLabel("employee")).toBe("Çalışan");
  });
});
