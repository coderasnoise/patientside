import type { StaffRole } from "./access";

export type MenuItem = { href: string; label: string };

// Menu of the staff panel. "Rehber" (handbook) and "Güvenlik" (two-factor) are for every staff member. "Rakamlar", "Ekip", "İçerik" and "Yorumlar" (review approval) are for admins only (the pages and actions check again).
export function buildMenuItems(role: StaffRole): MenuItem[] {
  const items: MenuItem[] = [
    { href: "/panel", label: "Genel Bakış" },
    { href: "/panel/hastalar", label: "Hastalar" },
    { href: "/panel/rehber", label: "Rehber" },
  ];
  if (role === "admin") {
    items.push({ href: "/panel/rakamlar", label: "Rakamlar" });
    items.push({ href: "/panel/ekip", label: "Ekip" });
    items.push({ href: "/panel/icerik", label: "İçerik" });
    items.push({ href: "/panel/yorumlar", label: "Yorumlar" });
  }
  items.push({ href: "/panel/guvenlik", label: "Güvenlik" });
  return items;
}

// "/panel" is active only on itself; the others also for their sub pages.
export function isMenuItemActive(href: string, pathname: string): boolean {
  if (href === "/panel") return pathname === "/panel";
  return pathname === href || pathname.startsWith(`${href}/`);
}
