import { describe, expect, it } from "vitest";
import { validatePackageInput, type PackageFormRaw } from "./validation";

const base: PackageFormRaw = {
  name: "  Standard   care ",
  description: " Text ",
  durationDays: "30",
  active: "on",
  prices: { GBP: "1.250,50", EUR: "1250.5", TRY: "" },
};

describe("validatePackageInput", () => {
  it("converts major units to minor units and marks empty currencies for removal", () => {
    const r = validatePackageInput(base);
    expect(r).toEqual({
      ok: true,
      value: {
        name: "Standard care",
        description: "Text",
        durationDays: 30,
        active: true,
        prices: { GBP: 125050, EUR: 125050 },
        removeCurrencies: ["TRY"],
      },
    });
  });
  it("stores an empty description as null", () => {
    const r = validatePackageInput({ ...base, description: "  " });
    expect(r.ok && r.value.description).toBeNull();
  });
  it("rejects zero, negative, malformed and over-precise prices per currency", () => {
    for (const bad of ["0", "0,00", "-5", "abc", "1,234", "1e3", "12 50", "99999999999"]) {
      const r = validatePackageInput({ ...base, prices: { GBP: bad, EUR: "10", TRY: "" } });
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.errors.prices?.GBP, bad).toBeTruthy();
    }
  });
  it("validates the duration as a whole number of days", () => {
    for (const bad of ["", "0", "-1", "1.5", "abc", "3651", "1e2"]) {
      const r = validatePackageInput({ ...base, durationDays: bad });
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.errors.durationDays, bad).toBeTruthy();
    }
    expect(validatePackageInput({ ...base, durationDays: "3650" }).ok).toBe(true);
  });
  it("requires a name within the length limit", () => {
    expect(validatePackageInput({ ...base, name: " " }).ok).toBe(false);
    expect(validatePackageInput({ ...base, name: "x".repeat(121) }).ok).toBe(false);
  });
  it("an active package needs at least one price, an inactive one does not", () => {
    const none = { ...base, prices: { GBP: "", EUR: "", TRY: "" } };
    const active = validatePackageInput(none);
    expect(active.ok).toBe(false);
    if (!active.ok) expect(active.errors.form).toBeTruthy();
    const inactive = validatePackageInput({ ...none, active: null });
    expect(inactive.ok && inactive.value.removeCurrencies).toEqual(["GBP", "EUR", "TRY"]);
  });
  it("active is false unless the checkbox sent a value", () => {
    const r = validatePackageInput({ ...base, active: null });
    expect(r.ok && r.value.active).toBe(false);
  });
  it("rejects non-string input safely", () => {
    expect(validatePackageInput({ name: 1, description: {}, durationDays: [], active: null, prices: {} }).ok).toBe(false);
  });
});
