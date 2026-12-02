import { describe, expect, it } from "vitest";
import { safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeNextPath("/account")).toBe("/account");
    expect(safeNextPath("/a/b?x=1#h")).toBe("/a/b?x=1#h");
  });
  it("falls back for missing values", () => {
    expect(safeNextPath(null)).toBe("/account");
    expect(safeNextPath(undefined)).toBe("/account");
    expect(safeNextPath("")).toBe("/account");
    expect(safeNextPath("", "/x")).toBe("/x");
  });
  it.each([
    "https://evil.com",
    "http://evil.com/account",
    "//evil.com",
    "///evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "javascript:alert(1)",
    "account",
    "/\t/evil.com",
    "/%0d%0a" + "\r\n",
  ])("rejects %j", (v) => {
    expect(safeNextPath(v)).toBe("/account");
  });
});
