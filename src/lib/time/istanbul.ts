// Europe/Istanbul has been on a fixed UTC+3 offset (no daylight saving) since September 2016, so day
// boundaries can be computed with plain arithmetic. The database uses the 'Europe/Istanbul' zone itself.
export const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// 'YYYY-MM-DD' -> {y, m, d} when it is a real calendar day, else null.
export function parseIsoDate(raw: unknown): { y: number; m: number; d: number } | null {
  if (typeof raw !== "string") return null;
  const match = DATE_RE.exec(raw);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return null;
  return { y, m, d };
}

// Calendar day (YYYY-MM-DD) in Istanbul of an instant given as ms since epoch, a Date or an ISO string.
export function istanbulDateOf(instant: number | Date | string): string {
  const ms = typeof instant === "number" ? instant : new Date(instant).getTime();
  if (!Number.isFinite(ms)) throw new RangeError("invalid instant");
  return new Date(ms + ISTANBUL_OFFSET_MS).toISOString().slice(0, 10);
}

// Instant (ms) at which the given Istanbul calendar day starts (00:00 +03:00).
export function istanbulDayStartMs(date: string): number {
  const p = parseIsoDate(date);
  if (!p) throw new RangeError("invalid date");
  return Date.UTC(p.y, p.m - 1, p.d) - ISTANBUL_OFFSET_MS;
}

// 'YYYY-MM-DD' plus n days (calendar arithmetic, no time zone involved).
export function addDays(date: string, n: number): string {
  const p = parseIsoDate(date);
  if (!p) throw new RangeError("invalid date");
  return new Date(Date.UTC(p.y, p.m - 1, p.d) + n * DAY_MS).toISOString().slice(0, 10);
}

// Whole days from a to b (b - a), both 'YYYY-MM-DD'.
export function daysBetween(a: string, b: string): number {
  const pa = parseIsoDate(a);
  const pb = parseIsoDate(b);
  if (!pa || !pb) throw new RangeError("invalid date");
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / DAY_MS);
}

// ISO 8601 text with the +03:00 offset, e.g. 2026-03-05T14:30:00+03:00 (used in the CSV export).
export function toIstanbulIso(instant: number | Date | string): string {
  const ms = typeof instant === "number" ? instant : new Date(instant).getTime();
  if (!Number.isFinite(ms)) throw new RangeError("invalid instant");
  return `${new Date(ms + ISTANBUL_OFFSET_MS).toISOString().slice(0, 19)}+03:00`;
}
