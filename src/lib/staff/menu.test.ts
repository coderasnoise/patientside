import { describe, expect, it } from "vitest";
import { buildMenuItems, isMenuItemActive } from "./menu";

describe("buildMenuItems", () => {
  it("admins see the numbers, team, content and review pages", () => {
    expect(buildMenuItems("admin")).toEqual([
      { href: "/panel", label: "Genel Bakış" },
      { href: "/panel/hastalar", label: "Hastalar" },
      { href: "/panel/rehber", label: "Rehber" },
      { href: "/panel/rakamlar", label: "Rakamlar" },
      { href: "/panel/ekip", label: "Ekip" },
      { href: "/panel/icerik", label: "İçerik" },
      { href: "/panel/yorumlar", label: "Yorumlar" },
      { href: "/panel/guvenlik", label: "Güvenlik" },
    ]);
  });
  it("every staff member sees the handbook and the security page", () => {
    for (const role of ["admin", "employee"] as const) {
      expect(buildMenuItems(role)).toContainEqual({ href: "/panel/rehber", label: "Rehber" });
      expect(buildMenuItems(role)).toContainEqual({ href: "/panel/guvenlik", label: "Güvenlik" });
    }
  });
  it("employees do not see the numbers, team or content pages", () => {
    const items = buildMenuItems("employee");
    expect(items.map((i) => i.href)).toEqual(["/panel", "/panel/hastalar", "/panel/rehber", "/panel/guvenlik"]);
    expect(items.some((i) => i.href.startsWith("/panel/icerik"))).toBe(false);
    expect(items.some((i) => i.href.startsWith("/panel/rakamlar"))).toBe(false);
    expect(items.some((i) => i.href.startsWith("/panel/yorumlar"))).toBe(false);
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
