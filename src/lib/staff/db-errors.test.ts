import { describe, expect, it } from "vitest";
import {
  LAST_ADMIN_MESSAGE,
  OWN_ROLE_MESSAGE,
  STAFF_GENERIC_ERROR,
  staffDbErrorMessage,
} from "./db-errors";

describe("staffDbErrorMessage", () => {
  it("maps the last-admin guard", () => {
    expect(
      staffDbErrorMessage({ code: "23514", message: "cannot remove the last active admin", hint: "last_active_admin" }),
    ).toBe(LAST_ADMIN_MESSAGE);
  });
  it("maps the own-role guard", () => {
    expect(
      staffDbErrorMessage({ code: "23514", message: "admins cannot change their own role or deactivate themselves" }),
    ).toBe(OWN_ROLE_MESSAGE);
  });
  it("maps permission errors and falls back to a generic message", () => {
    expect(staffDbErrorMessage({ code: "42501", message: "permission denied" })).toBe("Bu işlem için yetkiniz yok.");
    expect(staffDbErrorMessage({ code: "XX000", message: "boom" })).toBe(STAFF_GENERIC_ERROR);
    expect(staffDbErrorMessage(null)).toBe(STAFF_GENERIC_ERROR);
  });
});
