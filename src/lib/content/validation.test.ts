import { describe, expect, it } from "vitest";
import { BODY_MAX, SLUG_MAX, isValidSlug, validatePageInput } from "./validation";

describe("isValidSlug", () => {
  it("accepts lowercase words joined by single dashes", () => {
    for (const s of ["a", "about-us", "terms-2026", "9", "a-b-c"]) expect(isValidSlug(s), s).toBe(true);
  });
  it("rejects everything else", () => {
    for (const s of ["", "-a", "a-", "a--b", "A", "a_b", "a b", "a/b", "../x", "ü", "a".repeat(SLUG_MAX + 1)]) {
      expect(isValidSlug(s), s).toBe(false);
    }
    expect(isValidSlug(undefined)).toBe(false);
    expect(isValidSlug(5)).toBe(false);
    expect(isValidSlug("a".repeat(SLUG_MAX))).toBe(true);
  });
});

describe("validatePageInput", () => {
  const base = { slug: "about", title: "  About   us ", body: "Hi\r\nthere", published: "on" };
  it("normalises and accepts valid input", () => {
    expect(validatePageInput(base, { requireSlug: true })).toEqual({
      ok: true,
      value: { slug: "about", title: "About us", body: "Hi\nthere", published: true },
    });
  });
  it("published is false unless the checkbox sent a value", () => {
    const r = validatePageInput({ ...base, published: null }, { requireSlug: true });
    expect(r.ok && r.value.published).toBe(false);
  });
  it("reports Turkish errors per field", () => {
    const r = validatePageInput({ slug: "Bad Slug", title: " ", body: "x".repeat(BODY_MAX + 1), published: null }, { requireSlug: true });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(["body", "slug", "title"]);
      expect(r.errors.title).toBe("Başlığı girin.");
    }
  });
  it("ignores the slug on edit", () => {
    expect(validatePageInput({ ...base, slug: "!!" }, { requireSlug: false }).ok).toBe(true);
  });
  it("allows an empty body", () => {
    expect(validatePageInput({ ...base, body: "" }, { requireSlug: true }).ok).toBe(true);
  });
  it("rejects non-string values", () => {
    expect(validatePageInput({ slug: 1, title: {}, body: [], published: null }, { requireSlug: true }).ok).toBe(false);
  });
});
