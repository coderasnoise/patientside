import { describe, expect, it } from "vitest";
import { buildMenuItems, isMenuItemActive } from "./menu";

describe("buildMenuItems", () => {
  it("admins see the team page", () => {
    expect(buildMenuItems("admin")).toEqual([
      { href: "/panel", label: "Genel Bakış" },
      { href: "/panel/hastalar", label: "Hastalar" },
      { href: "/panel/ekip", label: "Ekip" },
    ]);
  });
  it("employees do not see the team page", () => {
    const items = buildMenuItems("employee");
    expect(items.map((i) => i.href)).toEqual(["/panel", "/panel/hastalar"]);
  });
});

describe("isMenuItemActive", () => {
  it("matches the overview only exactly", () => {
    expect(isMenuItemActive("/panel", "/panel")).toBe(true);
    expect(isMenuItemActive("/panel", "/panel/hastalar")).toBe(false);
  });
  it("matches sub pages but not look-alike prefixes", () => {
    expect(isMenuItemActive("/panel/hastalar", "/panel/hastalar")).toBe(true);
    expect(isMenuItemActive("/panel/hastalar", "/panel/hastalar/abc")).toBe(true);
    expect(isMenuItemActive("/panel/hastalar", "/panel/hastalarim")).toBe(false);
  });
});
