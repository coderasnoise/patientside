import { describe, expect, it } from "vitest";
import {
  accessSummary,
  daysLeftText,
  formatAccountDate,
  patientPaymentStatus,
  pickAccountCurrency,
  sortPeriodsNewestFirst,
  type AccountPayment,
  type AccountPeriod,
} from "./overview";

const NOW = Date.parse("2026-12-04T12:00:00Z");
const period = (over: Partial<AccountPeriod>): AccountPeriod => ({
  id: "p",
  packageName: "Package",
  startsAt: "2026-11-01T00:00:00Z",
  endsAt: "2026-12-31T00:00:00Z",
  status: "active",
  ...over,
});
const payment = (over: Partial<AccountPayment>): AccountPayment => ({
  id: "x",
  packageName: "Package",
  amountMinor: 1000,
  currency: "GBP",
  status: "succeeded",
  disputed: false,
  createdAt: "2026-11-01T00:00:00Z",
  paidAt: "2026-11-01T00:00:00Z",
  ...over,
});

describe("accessSummary", () => {
  it("returns none without periods", () => {
    expect(accessSummary([], NOW)).toEqual({ state: "none" });
  });

  it("reports the running period and the days left", () => {
    const s = accessSummary([period({ id: "a", endsAt: "2026-12-14T12:00:00Z" })], NOW);
    expect(s.state).toBe("active");
    if (s.state !== "active") return;
    expect(s.current?.id).toBe("a");
    expect(s.upcoming).toEqual([]);
    expect(s.accessUntil).toBe("2026-12-14T12:00:00Z");
    expect(s.daysLeft).toBe(10);
  });

  it("chains an extra package: access runs to the end of the later period", () => {
    const s = accessSummary(
      [
        period({ id: "extra", startsAt: "2026-12-14T12:00:00Z", endsAt: "2027-01-13T12:00:00Z" }),
        period({ id: "first", endsAt: "2026-12-14T12:00:00Z" }),
      ],
      NOW,
    );
    if (s.state !== "active") throw new Error("expected active");
    expect(s.current?.id).toBe("first");
    expect(s.upcoming.map((p) => p.id)).toEqual(["extra"]);
    expect(s.accessUntil).toBe("2027-01-13T12:00:00Z");
    expect(s.daysLeft).toBe(40);
  });

  it("treats an expired row still marked active as ended", () => {
    const s = accessSummary([period({ endsAt: "2026-12-01T00:00:00Z" })], NOW);
    expect(s).toEqual({ state: "ended", lastEndedAt: "2026-12-01T00:00:00Z" });
  });

  it("reports the latest end of completed periods", () => {
    const s = accessSummary(
      [
        period({ status: "completed", endsAt: "2026-06-01T00:00:00Z" }),
        period({ status: "completed", endsAt: "2026-09-01T00:00:00Z" }),
      ],
      NOW,
    );
    expect(s).toEqual({ state: "ended", lastEndedAt: "2026-09-01T00:00:00Z" });
  });

  it("rounds a partial day up and never goes negative", () => {
    const s = accessSummary([period({ endsAt: "2026-12-04T13:00:00Z" })], NOW);
    if (s.state !== "active") throw new Error("expected active");
    expect(s.daysLeft).toBe(1);
  });

  it("ignores rows with broken dates", () => {
    expect(accessSummary([period({ endsAt: "not a date" })], NOW)).toEqual({ state: "none" });
  });
});

describe("patientPaymentStatus", () => {
  it("maps each status to plain English", () => {
    expect(patientPaymentStatus("succeeded", false)).toEqual({ label: "Paid", tone: "paid" });
    expect(patientPaymentStatus("pending", false).label).toBe("Processing");
    expect(patientPaymentStatus("failed", false).label).toBe("Failed");
    expect(patientPaymentStatus("abandoned", false).label).toBe("Not completed");
    expect(patientPaymentStatus("weird", false).label).toBe("Unknown");
  });

  it("shows a disputed flag as under review whatever the status", () => {
    expect(patientPaymentStatus("succeeded", true)).toEqual({ label: "Under review", tone: "problem" });
    expect(patientPaymentStatus("disputed", false).label).toBe("Under review");
  });
});

describe("pickAccountCurrency", () => {
  it("uses a valid query parameter first", () => {
    expect(pickAccountCurrency("EUR", [payment({ currency: "TRY" })], "GBP")).toBe("EUR");
    expect(pickAccountCurrency(["TRY", "EUR"], [], "GBP")).toBe("TRY");
  });

  it("falls back to the latest successful payment, then the suggestion", () => {
    const payments = [
      payment({ currency: "EUR", paidAt: "2026-10-01T00:00:00Z" }),
      payment({ currency: "TRY", paidAt: "2026-11-01T00:00:00Z" }),
      payment({ currency: "GBP", status: "failed", paidAt: null, createdAt: "2026-12-01T00:00:00Z" }),
    ];
    expect(pickAccountCurrency("XXX", payments, "GBP")).toBe("TRY");
    expect(pickAccountCurrency(undefined, [], "EUR")).toBe("EUR");
  });
});

describe("formatting", () => {
  it("formats dates in en-GB and handles empty values", () => {
    expect(formatAccountDate("2027-01-13T12:00:00Z")).toBe("13 January 2027");
    expect(formatAccountDate(null)).toBe("-");
    expect(formatAccountDate("nope")).toBe("-");
  });

  it("words the days left", () => {
    expect(daysLeftText(0)).toBe("Ends today");
    expect(daysLeftText(1)).toBe("1 day left");
    expect(daysLeftText(30)).toBe("30 days left");
  });

  it("sorts periods newest first", () => {
    const sorted = sortPeriodsNewestFirst([
      period({ id: "old", startsAt: "2026-01-01T00:00:00Z" }),
      period({ id: "new", startsAt: "2026-06-01T00:00:00Z" }),
    ]);
    expect(sorted.map((p) => p.id)).toEqual(["new", "old"]);
  });
});
