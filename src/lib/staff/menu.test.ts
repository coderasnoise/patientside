import { describe, expect, it } from "vitest";
import { buildMenuItems, isMenuItemActive } from "./menu";

describe("buildMenuItems", () => {
  it("admins see the numbers, team and content pages", () => {
    expect(buildMenuItems("admin")).toEqual([
      { href: "/panel", label: "Genel Bakış" },
      { href: "/panel/hastalar", label: "Hastalar" },
      { href: "/panel/rakamlar", label: "Rakamlar" },
      { href: "/panel/ekip", label: "Ekip" },
      { href: "/panel/icerik", label: "İçerik" },
    ]);
  });
  it("employees do not see the numbers, team or content pages", () => {
    const items = buildMenuItems("employee");
    expect(items.map((i) => i.href)).toEqual(["/panel", "/panel/hastalar"]);
    expect(items.some((i) => i.href.startsWith("/panel/icerik"))).toBe(false);
    expect(items.some((i) => i.href.startsWith("/panel/rakamlar"))).toBe(false);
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
    expect(isMenuItemActive("/panel/icerik", "/panel/icerik/paketler/abc")).toBe(true);
    expect(isMenuItemActive("/panel/icerik", "/panel/icerikx")).toBe(false);
    expect(isMenuItemActive("/panel/rakamlar", "/panel/rakamlar/kurlar")).toBe(true);
  });
});
