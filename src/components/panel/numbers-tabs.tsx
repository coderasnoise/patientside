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
          className={`inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold transition-colors duration-300 ease-brand ${panelFocusRing} ${
            t.key === current
              ? "border-blue-700 bg-blue-700 text-white dark:border-gold-400 dark:bg-gold-400 dark:text-blue-950"
              : "border-zinc-400 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-white"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
