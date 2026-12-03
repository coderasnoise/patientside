import { describe, expect, it } from "vitest";
import { parseContent, parseInline, safeHttpUrl } from "./render";

const text = (t: string) => ({ type: "text", text: t });

describe("parseContent blocks", () => {
  it("splits paragraphs on blank lines and joins soft line breaks", () => {
    expect(parseContent("one\ntwo\n\nthree")).toEqual([
      { type: "paragraph", children: [text("one two")] },
      { type: "paragraph", children: [text("three")] },
    ]);
  });
  it("handles CRLF and surrounding blank space", () => {
    expect(parseContent("\r\n\r\na\r\n\r\n\r\nb\r\n")).toHaveLength(2);
    expect(parseContent("")).toEqual([]);
    expect(parseContent("   \n  ")).toEqual([]);
  });
  it("recognises ## and ### headings only with a space and text", () => {
    expect(parseContent("## Title\n### Sub")).toEqual([
      { type: "heading", level: 2, children: [text("Title")] },
      { type: "heading", level: 3, children: [text("Sub")] },
    ]);
    expect(parseContent("#### Deep")[0]).toEqual({ type: "paragraph", children: [text("#### Deep")] });
    expect(parseContent("#Nope")[0].type).toBe("paragraph");
    expect(parseContent("## ")[0].type).toBe("paragraph");
    expect(parseContent("# H1")[0].type).toBe("paragraph");
  });
  it("groups bullet items and ends the list at a blank line or other text", () => {
    const blocks = parseContent("- a\n- **b**\n\n- c\ntext");
    expect(blocks).toEqual([
      { type: "list", items: [[text("a")], [{ type: "bold", text: "b" }]] },
      { type: "list", items: [[text("c")]] },
      { type: "paragraph", children: [text("text")] },
    ]);
  });
  it("treats '-' without a space or without text as plain text", () => {
    expect(parseContent("-a")[0].type).toBe("paragraph");
    expect(parseContent("- ")[0].type).toBe("paragraph");
  });
  it("a heading ends the running paragraph", () => {
    expect(parseContent("para\n## H\nafter").map((b) => b.type)).toEqual(["paragraph", "heading", "paragraph"]);
  });
});

describe("parseInline", () => {
  it("parses bold and keeps surrounding text", () => {
    expect(parseInline("a **b** c")).toEqual([text("a "), { type: "bold", text: "b" }, text(" c")]);
  });
  it("leaves unmatched or empty emphasis as text", () => {
    expect(parseInline("a ** b")).toEqual([text("a ** b")]);
    expect(parseInline("****")).toEqual([text("****")]);
    expect(parseInline("** **")).toEqual([text("** **")]);
  });
  it("parses https and http links", () => {
    expect(parseInline("see [our site](https://example.com/a?b=1) now")).toEqual([
      text("see "),
      { type: "link", text: "our site", href: "https://example.com/a?b=1" },
      text(" now"),
    ]);
    expect(parseInline("[x](http://example.com)")).toEqual([{ type: "link", text: "x", href: "http://example.com/" }]);
  });
  it("never produces a link for non-http(s) schemes", () => {
    for (const bad of [
      "[x](javascript:alert(1))",
      "[x](JaVaScRiPt:alert(1))",
      "[x](data:text/html;base64,AAAA)",
      "[x](vbscript:msgbox)",
      "[x](//evil.example)",
      "[x](/relative)",
      "[x](mailto:a@b.co)",
      "[x]( https://example.com)",
      "[x](https://exa mple.com)",
      "[x](https://user:pw@example.com)",
      "[x](https://)",
      "[x](ftp://example.com)",
    ]) {
      expect(parseInline(bad).every((n) => n.type !== "link"), bad).toBe(true);
    }
  });
  it("keeps markup-looking input as inert text", () => {
    const nodes = parseInline("<script>alert(1)</script> <img src=x onerror=alert(1)> **<b>x</b>**");
    expect(nodes.every((n) => n.type !== "link")).toBe(true);
    const flat = nodes.map((n) => ("text" in n ? n.text : "")).join("");
    expect(flat).toContain("<script>alert(1)</script>");
    expect(flat).toContain("<b>x</b>");
  });
  it("handles nested and broken structures without links appearing from nowhere", () => {
    expect(parseInline("[a[b](https://x.com)")).toEqual([text("[a"), { type: "link", text: "b", href: "https://x.com/" }]);
    expect(parseInline("**[a](https://x.com)**")).toEqual([{ type: "bold", text: "[a](https://x.com)" }]);
    expect(parseInline("[**a**](https://x.com)").every((n) => n.type !== "link")).toBe(true);
    expect(parseInline("[a](https://x.com")).toEqual([text("[a](https://x.com")]);
    expect(parseInline("[](https://x.com)").every((n) => n.type !== "link")).toBe(true);
    expect(parseInline("[a]((https://x.com))").every((n) => n.type !== "link")).toBe(true);
  });
  it("stays fast on hostile input", () => {
    const start = Date.now();
    parseInline("[".repeat(50_000));
    parseInline("**a".repeat(20_000));
    parseInline(`[a](${"h".repeat(50_000)}`);
    parseContent("- ".repeat(20_000) + "\n" + "## ".repeat(20_000));
    expect(Date.now() - start).toBeLessThan(2000);
  });
});

describe("safeHttpUrl", () => {
  it("accepts plain http(s) and rejects everything else", () => {
    expect(safeHttpUrl("https://example.com")).toBe("https://example.com/");
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("https://example.com/\u0000")).toBeNull();
    expect(safeHttpUrl("https://example.com/\"onmouseover=x")).toBeNull();
    expect(safeHttpUrl("")).toBeNull();
  });
});
