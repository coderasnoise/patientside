import { describe, expect, it } from "vitest";
import type { FxRateRow } from "@/lib/fx/rates";
import { buildExportRow, exportFileName, minorToMajorText, parseExportRange, type PaymentExportRecord } from "./payments";

describe("parseExportRange", () => {
  it("builds Istanbul day boundaries (to is exclusive)", () => {
    const r = parseExportRange("2026-03-01", "2026-03-31");
    expect(r).toEqual({
      ok: true,
      range: {
        fromDate: "2026-03-01",
        toDate: "2026-03-31",
        fromIso: "2026-02-28T21:00:00.000Z",
        toIso: "2026-03-31T21:00:00.000Z",
      },
    });
  });
  it("accepts a single day and exactly 366 days", () => {
    expect(parseExportRange("2026-03-01", "2026-03-01").ok).toBe(true);
    expect(parseExportRange("2028-01-01", "2028-12-31").ok).toBe(true); // 2028 is a leap year: 366 days
  });
  it("rejects more than 366 days", () => {
    expect(parseExportRange("2026-01-01", "2027-01-02")).toMatchObject({ ok: false });
    expect(parseExportRange("2026-01-01", "2026-12-31").ok).toBe(true); // 365 days
    expect(parseExportRange("2026-01-01", "2027-01-01").ok).toBe(true); // 366 days
  });
  it("rejects missing, malformed and impossible dates and reversed ranges", () => {
    for (const [a, b] of [
      [null, "2026-03-01"],
      ["2026-03-01", undefined],
      ["2026-3-1", "2026-03-31"],
      ["2026-02-30", "2026-03-31"],
      ["01.03.2026", "31.03.2026"],
      ["2026-03-31", "2026-03-01"],
      ["2026-03-01'; drop table", "2026-03-31"],
    ] as const) {
      expect(parseExportRange(a, b)).toMatchObject({ ok: false });
    }
  });
});

describe("minorToMajorText", () => {
  it("uses a dot decimal and two digits", () => {
    expect(minorToMajorText(12050)).toBe("120.50");
    expect(minorToMajorText(5)).toBe("0.05");
    expect(minorToMajorText(100)).toBe("1.00");
    expect(minorToMajorText(123456789)).toBe("1234567.89");
  });
});

describe("exportFileName", () => {
  it("is derived from the validated dates only", () => {
    expect(exportFileName({ fromDate: "2026-03-01", toDate: "2026-03-31" })).toBe("odemeler_2026-03-01_2026-03-31.csv");
  });
});

describe("buildExportRow", () => {
  const rates: FxRateRow[] = [{ rateDate: "2026-03-06", currency: "GBP", tryPerUnit: 40 }];
  const base: PaymentExportRecord = {
    id: "pay-1",
    createdAt: "2026-03-07T10:00:00Z",
    paidAt: "2026-03-07T12:00:00Z",
    providerPaymentId: "iyz-1",
    fullName: "Ayşe Yılmaz",
    email: "ayse@example.com",
    phone: "+447700900123",
    packageName: "Paket A",
    currency: "GBP",
    amountMinor: 12050,
    status: "succeeded",
    disputed: false,
  };

  it("builds a full row with the weekend rate fallback", () => {
    expect(buildExportRow(base, rates)).toEqual([
      "pay-1",
      "2026-03-07T15:00:00+03:00",
      "iyz-1",
      "Ayşe Yılmaz",
      "ayse@example.com",
      "+447700900123",
      "Paket A",
      "GBP",
      "120.50",
      "Başarılı",
      "hayır",
      "4820.00",
    ]);
  });
  it("marks disputed payments and still estimates them", () => {
    const row = buildExportRow({ ...base, disputed: true }, rates);
    expect(row[10]).toBe("evet");
    expect(row[11]).toBe("4820.00");
    expect(buildExportRow({ ...base, status: "disputed" }, rates)[10]).toBe("evet");
  });
  it("leaves the estimate empty without a rate or for unpaid payments", () => {
    expect(buildExportRow(base, [])[11]).toBe("");
    expect(buildExportRow({ ...base, status: "pending", paidAt: null }, rates)[11]).toBe("");
    expect(buildExportRow({ ...base, status: "abandoned", paidAt: null }, rates)[9]).toBe("Yarıda bırakıldı");
  });
  it("TRY needs no rate, null contact fields become empty, date falls back to created_at", () => {
    const row = buildExportRow(
      { ...base, currency: "TRY", amountMinor: 500000, paidAt: null, status: "succeeded", fullName: null, email: null, phone: null, providerPaymentId: null, packageName: null },
      [],
    );
    expect(row[1]).toBe("2026-03-07T13:00:00+03:00");
    expect(row.slice(2, 7)).toEqual(["", "", "", "", ""]);
    expect(row[8]).toBe("5000.00");
    expect(row[11]).toBe("5000.00");
  });
});
