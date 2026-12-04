import { describe, expect, it } from "vitest";
import { fold, groupByCategory, normalizeQuery, plainText, queryTerms, searchArticles, type SearchableArticle } from "./search";

const a = (slug: string, title: string, body: string, extra: Partial<SearchableArticle> = {}): SearchableArticle => ({
  slug,
  title,
  category: "Genel",
  summary: "",
  body,
  ...extra,
});

const articles = [
  a("odeme-oncesi", "Ödemeden önce ne anlatılır", "Paketleri ve **24 saat** sözünü anlatın. İade yoktur.", {
    category: "Satış",
  }),
  a("iade", "İade talepleri", "Hasta iade isterse kibarca hizmetin hemen başladığını hatırlatın."),
  a("sikayet", "Şikâyet gelirse", "## Adımlar\n- Dinleyin\n- [Formu açın](https://example.com) ve not alın"),
];

describe("fold", () => {
  it("lowercases with Turkish rules and keeps the length", () => {
    for (const s of ["İADE", "ışık", "Şikâyet", "ÖDEME", "Çağrı"]) expect(fold(s).length).toBe(s.length);
    expect(fold("İADE ışık Şikâyet ÖDEME Çağrı")).toBe("iade isik sikayet odeme cagri");
  });
});

describe("normalizeQuery / queryTerms", () => {
  it("cleans control characters, whitespace and arrays", () => {
    expect(normalizeQuery(["  a\u0000\tb  ", "x"])).toBe("a b");
    expect(normalizeQuery(undefined)).toBe("");
    expect(normalizeQuery("x".repeat(500)).length).toBe(100);
  });
  it("dedupes folded terms", () => {
    expect(queryTerms("İade iade  IADE ödeme")).toEqual(["iade", "odeme"]);
  });
});

describe("plainText", () => {
  it("drops the formatting marks", () => {
    expect(plainText("## Başlık\n- **kalın** [link](https://x.y)\n\nson")).toBe("Başlık kalın link son");
  });
});

describe("searchArticles", () => {
  it("returns nothing for an empty query", () => {
    expect(searchArticles(articles, "   ")).toEqual([]);
  });
  it("finds articles without Turkish letters or case", () => {
    expect(searchArticles(articles, "sikayet").map((h) => h.article.slug)).toEqual(["sikayet"]);
    expect(searchArticles(articles, "ODEMEDEN").map((h) => h.article.slug)).toEqual(["odeme-oncesi"]);
  });
  it("requires every word", () => {
    expect(searchArticles(articles, "iade saat").map((h) => h.article.slug)).toEqual(["odeme-oncesi"]);
    expect(searchArticles(articles, "iade yokmuş").map((h) => h.article.slug)).toEqual([]);
  });
  it("ranks title hits above text hits", () => {
    expect(searchArticles(articles, "iade").map((h) => h.article.slug)).toEqual(["iade", "odeme-oncesi"]);
  });
  it("searches the section and summary too", () => {
    expect(searchArticles(articles, "satis").map((h) => h.article.slug)).toEqual(["odeme-oncesi"]);
    const withSummary = [a("x", "X", "metin", { summary: "Kısa özet burada" })];
    expect(searchArticles(withSummary, "ozet")).toHaveLength(1);
  });
  it("does not match link targets or formatting marks", () => {
    expect(searchArticles(articles, "example")).toEqual([]);
    expect(searchArticles(articles, "**")).toEqual([]);
  });
  it("marks the hits in the excerpt, using the original spelling", () => {
    const [hit] = searchArticles(articles, "saat");
    expect(hit.snippet.filter((p) => p.hit).map((p) => p.text)).toEqual(["saat"]);
    expect(hit.snippet.map((p) => p.text).join("")).toContain("24 saat sözünü");
    const [tr] = searchArticles(articles, "iade");
    expect(tr.snippet.some((p) => p.hit && p.text === "iade")).toBe(true);
  });
  it("shortens long texts around the first hit", () => {
    const long = a("l", "Uzun", `${"başlangıç ".repeat(40)}hedef kelime${" son".repeat(80)}`);
    const [hit] = searchArticles([long], "hedef");
    const text = hit.snippet.map((p) => p.text).join("");
    expect(text.startsWith("…")).toBe(true);
    expect(text.endsWith("…")).toBe(true);
    expect(text.length).toBeLessThan(260);
  });
  it("falls back to the summary when only the title matched", () => {
    const [hit] = searchArticles([a("t", "Kargo", "başka metin", { summary: "Özet" })], "kargo");
    expect(hit.snippet).toEqual([{ text: "Özet", hit: false }]);
  });
  it("treats regex and SQL characters as plain text", () => {
    expect(searchArticles([a("r", "100% (a+b)", "x")], "% (a+b)")).toHaveLength(1);
    expect(searchArticles(articles, ".*")).toEqual([]);
  });
});

describe("groupByCategory", () => {
  it("sorts sections and titles in Turkish order", () => {
    const g = groupByCategory([
      { category: "Satış", title: "Z" },
      { category: "Genel", title: "Ödeme" },
      { category: "Genel", title: "Çağrı" },
      { category: "Satış", title: "A" },
    ]);
    expect(g.map((s) => [s.category, s.articles.map((x) => x.title)])).toEqual([
      ["Genel", ["Çağrı", "Ödeme"]],
      ["Satış", ["A", "Z"]],
    ]);
  });
});
