import { describe, expect, it } from "vitest";
import { CSV_BOM, escapeCsvCell, neutralizeFormula, toCsvRow } from "./csv";

describe("escapeCsvCell", () => {
  it("leaves plain text alone and blanks null/undefined", () => {
    expect(escapeCsvCell("Ayşe Yılmaz")).toBe("Ayşe Yılmaz");
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(undefined)).toBe("");
    expect(escapeCsvCell(12.5)).toBe("12.5");
    expect(escapeCsvCell(true)).toBe("true");
  });
  it("quotes commas, quotes and line breaks, doubling quotes", () => {
    expect(escapeCsvCell("a,b")).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(escapeCsvCell("a\r\nb")).toBe('"a\r\nb"');
  });
  it("neutralizes formula starters with a leading apostrophe", () => {
    for (const s of ["=1+1", "+905551112233", "-1", "@SUM(A1)", "\tcmd", "\rcmd"]) {
      expect(neutralizeFormula(s)).toBe(`'${s}`);
    }
    expect(escapeCsvCell("=HYPERLINK(\"http://x\",\"y\")")).toBe(`"'=HYPERLINK(""http://x"",""y"")"`);
    expect(escapeCsvCell("=1,2")).toBe(`"'=1,2"`);
  });
  it("does not touch a formula character inside the text", () => {
    expect(escapeCsvCell("a=b")).toBe("a=b");
    expect(escapeCsvCell("x@y.com")).toBe("x@y.com");
  });
});

describe("toCsvRow", () => {
  it("joins with commas and ends with CRLF", () => {
    expect(toCsvRow(["a", "b,c", null, 3])).toBe('a,"b,c",,3\r\n');
  });
  it("exposes the BOM", () => {
    expect(CSV_BOM).toBe("﻿");
  });
});
