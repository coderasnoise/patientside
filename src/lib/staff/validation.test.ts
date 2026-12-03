import { describe, expect, it } from "vitest";
import {
  isUuid,
  validateActiveChange,
  validateAddStaff,
  validateRoleChange,
  validateStaffPassword,
} from "./validation";

const ID = "00000000-0000-4000-8000-0000000000a1";

describe("validateAddStaff", () => {
  it("accepts and normalizes valid input", () => {
    const r = validateAddStaff({ fullName: "  Ayşe   Yılmaz ", email: " ayse@ornek.com ", role: "employee" });
    expect(r).toEqual({ ok: true, value: { fullName: "Ayşe Yılmaz", email: "ayse@ornek.com", role: "employee" } });
  });
  it("reports every problem in Turkish", () => {
    const r = validateAddStaff({ fullName: " ", email: "bozuk", role: "owner" });
    expect(r).toEqual({
      ok: false,
      errors: {
        fullName: "Ad soyad girin.",
        email: "Geçerli bir e-posta adresi girin. Örnek: ad@ornek.com",
        role: "Rol seçin.",
      },
    });
  });
  it("rejects empty e-mail and over-long name", () => {
    const r = validateAddStaff({ fullName: "x".repeat(101), email: "", role: "admin" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.email).toBe("E-posta adresini girin.");
      expect(r.errors.fullName).toMatch(/100/);
    }
  });
});

describe("role / active changes", () => {
  it("validates the user id and role", () => {
    expect(validateRoleChange(ID, "admin")).toEqual({ ok: true, value: { userId: ID, role: "admin" } });
    expect(validateRoleChange("nope", "admin").ok).toBe(false);
    expect(validateRoleChange(ID, "root").ok).toBe(false);
  });
  it("validates the user id and active flag", () => {
    expect(validateActiveChange(ID, "false")).toEqual({ ok: true, value: { userId: ID, active: false } });
    expect(validateActiveChange(ID, "true")).toEqual({ ok: true, value: { userId: ID, active: true } });
    expect(validateActiveChange(ID, "yes").ok).toBe(false);
    expect(validateActiveChange("", "true").ok).toBe(false);
  });
  it("isUuid", () => {
    expect(isUuid(ID)).toBe(true);
    expect(isUuid("1; drop table staff")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});

describe("validateStaffPassword", () => {
  it("uses the shared password rules with Turkish messages", () => {
    expect(validateStaffPassword("", "")).toBe("Şifre girin.");
    expect(validateStaffPassword("kisa1", "kisa1")).toBe("Şifre en az 10 karakter olmalı.");
    expect(validateStaffPassword("1234567890", "1234567890")).toBe("Şifre en az bir harf içermeli.");
    expect(validateStaffPassword("abcdefghijk", "abcdefghijk")).toBe("Şifre en az bir rakam içermeli.");
  });
  it("requires the confirmation to match", () => {
    expect(validateStaffPassword("abcdefghij1", "abcdefghij2")).toBe("Şifreler aynı değil.");
    expect(validateStaffPassword("abcdefghij1", "abcdefghij1")).toBeUndefined();
  });
});
