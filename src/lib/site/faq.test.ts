import { describe, expect, it } from "vitest";
import { buildFaqJsonLd, FAQ_ITEMS, serializeJsonLd } from "./faq";

describe("FAQ data", () => {
  it("has unique, URL safe ids and non-empty text", () => {
    const ids = FAQ_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of FAQ_ITEMS) {
      expect(i.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(i.question.trim()).not.toBe("");
      expect(i.answer.trim()).not.toBe("");
    }
  });
});

describe("buildFaqJsonLd", () => {
  it("maps every item to a Question with an accepted Answer, in order", () => {
    const ld = buildFaqJsonLd(FAQ_ITEMS);
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity).toHaveLength(FAQ_ITEMS.length);
    ld.mainEntity.forEach((q, i) => {
      expect(q.name).toBe(FAQ_ITEMS[i].question);
      expect(q.acceptedAnswer.text).toBe(FAQ_ITEMS[i].answer);
      expect(q.acceptedAnswer["@type"]).toBe("Answer");
    });
  });
  it("handles an empty list", () => {
    expect(buildFaqJsonLd([]).mainEntity).toEqual([]);
  });
});

describe("serializeJsonLd", () => {
  it("escapes '<' so a script tag cannot be closed", () => {
    const s = serializeJsonLd({ a: "</script><b>" });
    expect(s).not.toContain("<");
    expect(JSON.parse(s)).toEqual({ a: "</script><b>" });
  });
});
