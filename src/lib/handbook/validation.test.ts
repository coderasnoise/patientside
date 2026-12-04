import { describe, expect, it } from "vitest";
import { BODY_MAX, SLUG_MAX, isValidSlug, slugify, validateArticleInput } from "./validation";

const base = { slug: "", title: "Ödeme öncesi", category: "", summary: "", body: "Metin", published: null };

describe("slugify", () => {
  it("turns Turkish titles into ASCII addresses", () => {
    expect(slugify("Ödemeden önce ne söylenir?")).toBe("odemeden-once-ne-soylenir");
    expect(slugify("İADE ve Şikâyet: Ç/Ğ/Ü/I")).toBe("iade-ve-sikayet-c-g-u-i");
    expect(slugify("  --  ")).toBe("");
  });
  it("caps the length without a trailing dash", () => {
    const s = slugify(`${"a".repeat(SLUG_MAX - 1)} b`);
    expect(s.length).toBeLessThanOrEqual(SLUG_MAX);
    expect(s.endsWith("-")).toBe(false);
    expect(isValidSlug(s)).toBe(true);
  });
});

describe("validateArticleInput", () => {
  it("fills the address from the title and the section with Genel", () => {
    const r = validateArticleInput(base);
    expect(r).toEqual({
      ok: true,
      value: { slug: "odeme-oncesi", title: "Ödeme öncesi", category: "Genel", summary: "", body: "Metin", published: false },
    });
  });
  it("keeps a typed address and collapses whitespace in one-line fields", () => {
    const r = validateArticleInput({ ...base, slug: " iade ", title: "  A   B ", category: " Satış  sonrası ", published: "on" });
    expect(r.ok && r.value).toMatchObject({ slug: "iade", title: "A B", category: "Satış sonrası", published: true });
  });
  it("rejects bad addresses, empty titles and empty text", () => {
    const r = validateArticleInput({ ...base, slug: "Kötü adres", title: " ", body: "  " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["body", "slug", "title"]);
  });
  it("asks for an address when the title has no usable letters", () => {
    const r = validateArticleInput({ ...base, title: "???" });
    expect(r.ok === false && r.errors.slug).toMatch(/adres/i);
  });
  it("enforces the length limits", () => {
    const r = validateArticleInput({
      ...base,
      category: "x".repeat(61),
      summary: "x".repeat(301),
      body: "x".repeat(BODY_MAX + 1),
    });
    expect(r.ok === false && Object.keys(r.errors).sort()).toEqual(["body", "category", "summary"]);
  });
  it("normalises line endings in the text", () => {
    const r = validateArticleInput({ ...base, body: "a\r\nb\rc" });
    expect(r.ok && r.value.body).toBe("a\nb\nc");
  });
});
