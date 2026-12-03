import Link from "next/link";
import { panelFocusRing } from "./ui";

const TABS = [
  { href: "/panel/rakamlar", label: "Rakamlar", key: "rakamlar" },
  { href: "/panel/rakamlar/kurlar", label: "Kurlar", key: "kurlar" },
  { href: "/panel/rakamlar/disa-aktar", label: "Ödeme listesini dışa aktar", key: "disa-aktar" },
] as const;

export type NumbersTab = (typeof TABS)[number]["key"];

export function NumbersTabs({ current }: { current: NumbersTab }) {
  return (
    <nav aria-label="Rakamlar bölümleri" className="flex flex-wrap gap-2">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-md border px-4 text-base ${panelFocusRing} ${
            t.key === current
              ? "border-blue-700 bg-blue-700 text-white dark:border-blue-400 dark:bg-blue-500 dark:text-zinc-950"
              : "border-zinc-500 text-zinc-900 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
