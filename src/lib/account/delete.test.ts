import { describe, expect, it, vi } from "vitest";
import { deleteOwnAccount, type DeleteAccountDeps } from "./delete";

function fake(over: Partial<DeleteAccountDeps> = {}) {
  const calls: string[] = [];
  const deps: DeleteAccountDeps = {
    isStaff: vi.fn(async () => (calls.push("isStaff"), false)),
    verifyPassword: vi.fn(async () => (calls.push("verify"), "ok" as const)),
    findContactId: vi.fn(async () => (calls.push("find"), "contact-1")),
    anonymize: vi.fn(async () => (calls.push("anonymize"), { status: "anonymized" })),
    deleteAuthUser: vi.fn(async () => (calls.push("deleteAuth"), "deleted" as const)),
    confirmAuthDeleted: vi.fn(async () => void calls.push("confirm")),
    ...over,
  };
  return { deps, calls };
}
const input = { userId: "u1", email: "a@x.test", confirmation: "DELETE", password: "pw" };
const nothingDeleted = (deps: DeleteAccountDeps) => {
  expect(deps.anonymize).not.toHaveBeenCalled();
  expect(deps.deleteAuthUser).not.toHaveBeenCalled();
};

describe("deleteOwnAccount", () => {
  it("success: verify, then anonymize FIRST, then delete the auth user, then confirm", async () => {
    const { deps, calls } = fake();
    expect(await deleteOwnAccount(deps, input)).toEqual({ ok: true });
    expect(calls).toEqual(["isStaff", "verify", "find", "anonymize", "deleteAuth", "confirm"]);
    expect(deps.verifyPassword).toHaveBeenCalledWith("a@x.test", "pw");
    expect(deps.anonymize).toHaveBeenCalledWith("contact-1");
  });

  it("wrong password: nothing is deleted", async () => {
    const { deps } = fake({ verifyPassword: vi.fn(async () => "wrong" as const) });
    expect(await deleteOwnAccount(deps, input)).toEqual({ ok: false, reason: "wrong_password" });
    nothingDeleted(deps);
    expect(deps.findContactId).not.toHaveBeenCalled();
  });

  it.each(["rate_limited", "error"] as const)("password check '%s': nothing is deleted", async (r) => {
    const { deps } = fake({ verifyPassword: vi.fn(async () => r) });
    const res = await deleteOwnAccount(deps, input);
    expect(res.ok).toBe(false);
    nothingDeleted(deps);
  });

  it("staff is refused before the password is even checked", async () => {
    const { deps } = fake({ isStaff: vi.fn(async () => true) });
    expect(await deleteOwnAccount(deps, input)).toEqual({ ok: false, reason: "staff" });
    expect(deps.verifyPassword).not.toHaveBeenCalled();
    nothingDeleted(deps);
  });

  it("a failing staff lookup fails closed", async () => {
    const { deps } = fake({
      isStaff: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    expect(await deleteOwnAccount(deps, input)).toEqual({ ok: false, reason: "error" });
    nothingDeleted(deps);
  });

  it.each(["", "delete", "Delete", "DELETE ME", "DELET"])("confirmation %j is refused", async (c) => {
    const { deps } = fake();
    expect(await deleteOwnAccount(deps, { ...input, confirmation: c })).toEqual({ ok: false, reason: "confirmation" });
    expect(deps.verifyPassword).not.toHaveBeenCalled();
    nothingDeleted(deps);
  });

  it("surrounding spaces around DELETE are tolerated; an empty password is refused", async () => {
    expect((await deleteOwnAccount(fake().deps, { ...input, confirmation: "  DELETE " })).ok).toBe(true);
    const { deps } = fake();
    expect(await deleteOwnAccount(deps, { ...input, password: "" })).toEqual({ ok: false, reason: "password_missing" });
    expect(deps.verifyPassword).not.toHaveBeenCalled();
  });

  it("anonymize failing or refusing means the auth user is NOT deleted", async () => {
    for (const anonymize of [
      vi.fn(async () => {
        throw new Error("boom");
      }),
      vi.fn(async () => ({ status: "is_staff" })),
      vi.fn(async () => ({ status: "not_found" })),
    ]) {
      const { deps } = fake({ anonymize });
      expect(await deleteOwnAccount(deps, input)).toEqual({ ok: false, reason: "error" });
      expect(deps.deleteAuthUser).not.toHaveBeenCalled();
    }
  });

  it("already anonymized (a retry) goes on to delete the auth user", async () => {
    const { deps } = fake({ anonymize: vi.fn(async () => ({ status: "already_anonymized" })) });
    expect(await deleteOwnAccount(deps, input)).toEqual({ ok: true });
    expect(deps.deleteAuthUser).toHaveBeenCalled();
  });

  it("a user without a contact only loses the auth user", async () => {
    const { deps } = fake({ findContactId: vi.fn(async () => null) });
    expect(await deleteOwnAccount(deps, input)).toEqual({ ok: true });
    expect(deps.anonymize).not.toHaveBeenCalled();
    expect(deps.deleteAuthUser).toHaveBeenCalledWith("u1");
  });

  it("auth deletion failing (or throwing) after anonymize is reported so the user can retry; not confirmed", async () => {
    for (const deleteAuthUser of [
      vi.fn(async () => "failed" as const),
      vi.fn(async () => {
        throw new Error("x");
      }),
    ]) {
      const { deps } = fake({ deleteAuthUser });
      expect(await deleteOwnAccount(deps, input)).toEqual({ ok: false, reason: "auth_delete_failed" });
      expect(deps.anonymize).toHaveBeenCalled();
      expect(deps.confirmAuthDeleted).not.toHaveBeenCalled();
    }
  });

  it("a failing confirm step does not fail the deletion", async () => {
    const { deps } = fake({
      confirmAuthDeleted: vi.fn(async () => {
        throw new Error("x");
      }),
    });
    expect(await deleteOwnAccount(deps, input)).toEqual({ ok: true });
  });
});
