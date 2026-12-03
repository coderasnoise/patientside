import type { StaffRole } from "./access";

export type MenuItem = { href: string; label: string };

// Menu of the staff panel. "Ekip" is for admins only (the page checks again).
export function buildMenuItems(role: StaffRole): MenuItem[] {
  const items: MenuItem[] = [
    { href: "/panel", label: "Genel Bakış" },
    { href: "/panel/hastalar", label: "Hastalar" },
  ];
  if (role === "admin") items.push({ href: "/panel/ekip", label: "Ekip" });
  return items;
}

// "/panel" is active only on itself; the others also for their sub pages.
export function isMenuItemActive(href: string, pathname: string): boolean {
  if (href === "/panel") return pathname === "/panel";
  return pathname === href || pathname.startsWith(`${href}/`);
}
