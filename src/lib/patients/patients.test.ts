import { describe, expect, it } from "vitest";
import {
  consentLabel,
  contactStatusLabel,
  paymentStatusLabel,
  paymentStatusTone,
  periodStatusLabel,
} from "./labels";
import {
  MAX_PAGE,
  advisorChange,
  buildListHref,
  formatDate,
  normalizeSearchQuery,
  pageCount,
  parseListParams,
  parsePageParam,
  parseStatusParam,
} from "./search";

describe("normalizeSearchQuery", () => {
  it("trims, collapses whitespace and removes control characters", () => {
    expect(normalizeSearchQuery("  ayşe \t  yılmaz\n")).toBe("ayşe yılmaz");
    expect(normalizeSearchQuery("a\u0000b")).toBe("a b");
  });
  it("caps the length at 100", () => {
    expect(normalizeSearchQuery("x".repeat(500))).toHaveLength(100);
    expect(normalizeSearchQuery(`${"x".repeat(99)} y`)).toBe("x".repeat(99));
  });
  it("handles non-strings and arrays", () => {
    expect(normalizeSearchQuery(undefined)).toBe("");
    expect(normalizeSearchQuery(5)).toBe("");
    expect(normalizeSearchQuery(["  a ", "b"])).toBe("a");
  });
  it("keeps special characters as they are (the database treats them as text)", () => {
    expect(normalizeSearchQuery("100% _a'; --")).toBe("100% _a'; --");
  });
});

describe("page and status params", () => {
  it("parses valid pages and falls back to 1", () => {
    expect(parsePageParam("3")).toBe(3);
    for (const bad of [undefined, "", "0", "-2", "1.5", "abc", "1e3", "9999999999", "  2"]) {
      expect(parsePageParam(bad)).toBe(1);
    }
    expect(parsePageParam(["4", "5"])).toBe(4);
    expect(parsePageParam("999999")).toBe(MAX_PAGE);
  });
  it("accepts only known statuses", () => {
    expect(parseStatusParam("lead")).toBe("lead");
    expect(parseStatusParam("patient")).toBe("patient");
    expect(parseStatusParam("x")).toBeNull();
    expect(parseStatusParam(undefined)).toBeNull();
  });
  it("parseListParams combines them", () => {
    expect(parseListParams({ q: " ali ", durum: "completed", sayfa: "2" })).toEqual({
      q: "ali",
      status: "completed",
      page: 2,
    });
    expect(parseListParams({})).toEqual({ q: "", status: null, page: 1 });
  });
});

describe("buildListHref / pageCount / formatDate", () => {
  it("omits defaults and encodes values", () => {
    expect(buildListHref({})).toBe("/panel/hastalar");
    expect(buildListHref({ q: "a&b", status: "lead", page: 1 })).toBe("/panel/hastalar?q=a%26b&durum=lead");
    expect(buildListHref({ page: 3 })).toBe("/panel/hastalar?sayfa=3");
  });
  it("counts pages", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(25)).toBe(1);
    expect(pageCount(26)).toBe(2);
  });
  it("formats dates in Turkish and tolerates bad input", () => {
    expect(formatDate("2026-03-01T10:00:00Z")).toBe("01.03.2026");
    expect(formatDate(null)).toBe("-");
    expect(formatDate("nope")).toBe("-");
  });
});

describe("labels", () => {
  it("maps contact, period and payment statuses", () => {
    expect(contactStatusLabel("lead")).toBe("Aday");
    expect(contactStatusLabel("patient")).toBe("Hasta");
    expect(contactStatusLabel("completed")).toBe("Tamamlanan");
    expect(contactStatusLabel("zzz")).toBe("Bilinmiyor");
    expect(periodStatusLabel("active")).toBe("Aktif");
    expect(periodStatusLabel("completed")).toBe("Tamamlandı");
    expect(paymentStatusLabel("succeeded")).toBe("Başarılı");
    expect(paymentStatusLabel("failed")).toBe("Başarısız");
    expect(paymentStatusLabel("pending")).toBe("Beklemede");
    expect(paymentStatusLabel("abandoned")).toBe("Yarıda bırakıldı");
    expect(paymentStatusLabel("disputed")).toBe("İtiraz");
  });
  it("the disputed flag overrides the status", () => {
    expect(paymentStatusLabel("succeeded", true)).toBe("İtiraz");
    expect(paymentStatusTone("succeeded", true)).toBe("red");
    expect(paymentStatusTone("succeeded")).toBe("green");
  });
  it("labels consent", () => {
    expect(consentLabel(true)).toBe("İzin var");
    expect(consentLabel(false)).toBe("İzin yok");
  });
});

describe("advisorChange", () => {
  const a = "11111111-1111-4111-8111-111111111111";
  const p = "22222222-2222-4222-8222-222222222222";
  it("accepts an active staff id", () => {
    expect(advisorChange(p, a, new Set([a]))).toEqual({ ok: true, value: { periodId: p, advisorId: a } });
  });
  it("rejects bad ids and non-active staff", () => {
    expect(advisorChange("x", a, new Set([a])).ok).toBe(false);
    expect(advisorChange(p, "x", new Set([a])).ok).toBe(false);
    expect(advisorChange(p, a, new Set()).ok).toBe(false);
    expect(advisorChange(null, a, new Set([a])).ok).toBe(false);
  });
});
