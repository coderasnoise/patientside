import type { BadgeTone } from "@/lib/patients/labels";

const TONES: Record<BadgeTone, string> = {
  green: "border-green-700 text-green-900 dark:border-green-400 dark:text-green-200",
  blue: "border-blue-700 text-blue-900 dark:border-blue-400 dark:text-blue-200",
  amber: "border-amber-700 text-amber-900 dark:border-amber-400 dark:text-amber-200",
  red: "border-red-700 text-red-900 dark:border-red-400 dark:text-red-200",
  zinc: "border-zinc-500 text-zinc-800 dark:text-zinc-200",
};

export function Badge({ tone, children }: { tone: BadgeTone; children: React.ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-md border px-2 py-0.5 text-sm ${TONES[tone]}`}>
      {children}
    </span>
  );
}
