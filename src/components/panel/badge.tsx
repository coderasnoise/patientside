import type { BadgeTone } from "@/lib/patients/labels";

// Tinted pills: a faint fill of the tone with a stronger text colour (≥ 4.5:1 on the card in both themes).
const TONES: Record<BadgeTone, string> = {
  green: "border-green-700/30 bg-green-50 text-green-900 dark:border-green-400/30 dark:bg-green-400/10 dark:text-green-200",
  blue: "border-blue-700/30 bg-blue-50 text-blue-900 dark:border-gold-400/30 dark:bg-gold-400/10 dark:text-gold-200",
  amber: "border-amber-700/30 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200",
  red: "border-red-700/30 bg-red-50 text-red-900 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200",
  zinc: "border-zinc-500/30 bg-zinc-100 text-zinc-800 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200",
};

export function Badge({ tone, children }: { tone: BadgeTone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}
