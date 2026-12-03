import { addDays, istanbulDateOf, ISTANBUL_OFFSET_MS } from "@/lib/time/istanbul";

// Month handling for the admin numbers screen. Months are calendar months in Europe/Istanbul.

const MONTH_RE = /^(\d{4})-(\d{2})$/;
const MIN_YEAR = 2020;

export const MONTH_NAMES_TR = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
] as const;

export type MonthRange = {
  /** 'YYYY-MM' */
  month: string;
  /** Inclusive start instant (ISO, UTC) = 00:00 Istanbul on day 1. */
  from: string;
  /** Exclusive end instant (ISO, UTC) = 00:00 Istanbul on day 1 of the next month. */
  to: string;
  /** e.g. 'Mart 2026' */
  label: string;
  previous: string;
  next: string;
};

export function currentMonthIstanbul(nowMs: number): string {
  return istanbulDateOf(nowMs).slice(0, 7);
}

function shiftMonth(y: number, m: number, delta: number): string {
  const idx = y * 12 + (m - 1) + delta;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}`;
}

function parseMonth(raw: string): { y: number; m: number } | null {
  const match = MONTH_RE.exec(raw);
  if (!match) return null;
  const [y, m] = [Number(match[1]), Number(match[2])];
  if (m < 1 || m > 12 || y < MIN_YEAR || y > 2100) return null;
  return { y, m };
}

// ?ay=YYYY-MM -> a valid month that is not in the future; anything else (missing, malformed, array,
// out of range, future) falls back to the current month in Istanbul.
export function parseMonthParam(raw: unknown, nowMs: number): string {
  const current = currentMonthIstanbul(nowMs);
  if (typeof raw !== "string" || parseMonth(raw) === null) return current;
  return raw > current ? current : raw; // 'YYYY-MM' strings compare chronologically
}

export function monthRange(month: string): MonthRange {
  const p = parseMonth(month);
  if (!p) throw new RangeError("invalid month");
  const start = (y: number, m: number) => new Date(Date.UTC(y, m - 1, 1) - ISTANBUL_OFFSET_MS).toISOString();
  const next = shiftMonth(p.y, p.m, 1);
  const np = parseMonth(next)!;
  return {
    month,
    from: start(p.y, p.m),
    to: start(np.y, np.m),
    label: `${MONTH_NAMES_TR[p.m - 1]} ${p.y}`,
    previous: shiftMonth(p.y, p.m, -1),
    next,
  };
}

// Months for the selector, newest first, from the current month back `count` months (not before MIN_YEAR).
export function monthOptions(nowMs: number, count = 24): Array<{ value: string; label: string }> {
  const current = parseMonth(currentMonthIstanbul(nowMs))!;
  const out: Array<{ value: string; label: string }> = [];
  for (let i = 0; i < count; i++) {
    const value = shiftMonth(current.y, current.m, -i);
    if (parseMonth(value) === null) break;
    out.push({ value, label: monthRange(value).label });
  }
  return out;
}

// First and last Istanbul day (YYYY-MM-DD) of the previous calendar month (default of the export form).
export function previousMonthDates(nowMs: number): { from: string; to: string } {
  const prev = monthRange(currentMonthIstanbul(nowMs)).previous;
  const first = `${prev}-01`;
  const nextFirst = `${monthRange(prev).next}-01`;
  return { from: first, to: addDays(nextFirst, -1) };
}
