import { describe, expect, it } from "vitest";
import {
  formatTry,
  istanbulDateInput,
  minorToTryInput,
  parseDateInput,
  parseTryToMinor,
  validateLawyerInput,
} from "./validation";

describe("parseTryToMinor", () => {
  it("accepts Turkish and plain formats", () => {
    expect(parseTryToMinor("1.250,50")).toBe(125050);
    expect(parseTryToMinor("1250.5")).toBe(125050);
    expect(parseTryToMinor("1250")).toBe(125000);
    expect(parseTryToMinor("1.250")).toBe(125000);
    expect(parseTryToMinor("1.250.000,5")).toBe(125000050);
    expect(parseTryToMinor("0,5")).toBe(50);
    expect(parseTryToMinor("0")).toBe(0);
    expect(parseTryToMinor("  300,05 ")).toBe(30005);
    expect(parseTryToMinor("12.5")).toBe(1250);
  });
  it("rejects negatives, garbage, empty and too many decimals", () => {
    for (const bad of ["-5", "-1.250,50", "abc", "12abc", "", "  ", "1,2,3", "1.2.3", "1,234", "1250.555", "1.250,555", "1e3", "NaN", "Infinity", "₺100", "100 TL", "--1", "+5", ",5", ".5"]) {
      expect(parseTryToMinor(bad), bad).toBeNull();
    }
    expect(parseTryToMinor(undefined)).toBeNull();
    expect(parseTryToMinor(12)).toBeNull();
  });
  it("rejects amounts larger than the int column", () => {
    expect(parseTryToMinor("21474836,47")).toBe(2147483647);
    expect(parseTryToMinor("21474836,48")).toBeNull();
    expect(parseTryToMinor("99999999999999999999")).toBeNull();
  });
});

describe("format helpers", () => {
  it("round-trips through the input format", () => {
    for (const m of [0, 5, 50, 125050, 2147483647]) expect(parseTryToMinor(minorToTryInput(m))).toBe(m);
    expect(minorToTryInput(125005)).toBe("1250,05");
  });
  it("formats TRY for display", () => {
    expect(formatTry(125050).replace(/\s| /g, "")).toBe("₺1.250,50");
  });
});

describe("dates", () => {
  it("accepts real calendar dates only", () => {
    expect(parseDateInput("2026-03-01")).toBe("2026-03-01");
    expect(parseDateInput("2026-02-30")).toBeNull();
    expect(parseDateInput("2026-13-01")).toBeNull();
    expect(parseDateInput("1999-01-01")).toBeNull();
    expect(parseDateInput("01.03.2026")).toBeNull();
    expect(parseDateInput(null)).toBeNull();
  });
  it("uses Turkey time for the date part", () => {
    expect(istanbulDateInput("2026-03-01T22:30:00Z")).toBe("2026-03-02");
    expect(istanbulDateInput("2026-03-01T20:30:00Z")).toBe("2026-03-01");
  });
});

describe("validateLawyerInput", () => {
  const ok = {
    periodId: "22222222-2222-4222-8222-222222222222",
    lawyerName: "  Av.  Mehmet   Kaya ",
    lawyerContact: " 0555 111 22 33 ",
    assignedDate: "2026-03-01",
    cost: "1.250,50",
  };
  it("normalises valid input", () => {
    expect(validateLawyerInput(ok)).toEqual({
      ok: true,
      value: {
        periodId: ok.periodId,
        lawyerName: "Av. Mehmet Kaya",
        lawyerContact: "0555 111 22 33",
        assignedAt: "2026-03-01T00:00:00+03:00",
        costMinor: 125050,
      },
    });
  });
  it("treats empty contact as null", () => {
    const r = validateLawyerInput({ ...ok, lawyerContact: "  " });
    expect(r.ok && r.value.lawyerContact).toBeNull();
  });
  it("reports every problem in Turkish", () => {
    const r = validateLawyerInput({ periodId: "x", lawyerName: " ", lawyerContact: "a".repeat(201), assignedDate: "2026-02-31", cost: "-3" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(["assignedDate", "cost", "lawyerContact", "lawyerName", "periodId"]);
      expect(r.errors.lawyerName).toBe("Avukat adını girin.");
    }
  });
  it("rejects a name over 100 characters", () => {
    expect(validateLawyerInput({ ...ok, lawyerName: "a".repeat(101) }).ok).toBe(false);
  });
});
