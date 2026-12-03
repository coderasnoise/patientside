// Lawyer assignment helpers. The cost is ALWAYS in TRY (the company pays lawyers in lira); the database
// column cost_minor has no currency and stores kurus (minor units).

export const MAX_COST_MINOR = 2_147_483_647; // int column

// Parses a TRY amount typed by staff into kurus. Accepts '1.250,50' (Turkish), '1250.5', '1250', '1.250'
// (thousands dot), '0,5'. Rejects negatives, empty text, letters, more than 2 decimals, and amounts that do
// not fit the column. Returns null when invalid.
export function parseTryToMinor(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (s === "") return null;
  let normalized: string;
  if (/^\d+$/.test(s)) {
    normalized = s;
  } else if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s) || /^\d+,\d{1,2}$/.test(s)) {
    normalized = s.replace(/\./g, "").replace(",", "."); // 1.250,50 -> 1250.50
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    normalized = s.replace(/\./g, ""); // 1.250 -> 1250 (Turkish thousands separator)
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    normalized = s; // 1250.5
  } else {
    return null;
  }
  const [whole, frac = ""] = normalized.split(".");
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor < 0 || minor > MAX_COST_MINOR) return null;
  return minor;
}

// For the edit form: 125050 -> '1250,50'. No thousands separator, so the value parses back unchanged.
export function minorToTryInput(minor: number): string {
  const whole = Math.floor(minor / 100);
  const frac = String(minor % 100).padStart(2, "0");
  return `${whole},${frac}`;
}

export function formatTry(minor: number): string {
  return new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(minor / 100);
}

export type LawyerInput = {
  periodId: string;
  lawyerName: string;
  lawyerContact: string | null;
  assignedAt: string; // ISO timestamp
  costMinor: number;
};
export type LawyerErrors = Partial<Record<"lawyerName" | "lawyerContact" | "assignedDate" | "cost" | "periodId", string>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 'YYYY-MM-DD' -> a calendar-valid date between 2000 and 2100, else null.
export function parseDateInput(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return null;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

// Date part of a timestamp in Turkey time (for the form default and the edit form).
export function istanbulDateInput(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  return parts; // en-CA gives YYYY-MM-DD
}

export function validateLawyerInput(raw: {
  periodId: unknown;
  lawyerName: unknown;
  lawyerContact: unknown;
  assignedDate: unknown;
  cost: unknown;
}): { ok: true; value: LawyerInput } | { ok: false; errors: LawyerErrors } {
  const errors: LawyerErrors = {};
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  const periodId = str(raw.periodId);
  if (!UUID.test(periodId)) errors.periodId = "Hizmet dönemi bulunamadı.";

  const lawyerName = str(raw.lawyerName).replace(/\s+/g, " ").trim();
  if (lawyerName === "") errors.lawyerName = "Avukat adını girin.";
  else if (lawyerName.length > 100) errors.lawyerName = "Avukat adı en fazla 100 karakter olabilir.";

  const contactRaw = str(raw.lawyerContact).replace(/\s+/g, " ").trim();
  if (contactRaw.length > 200) errors.lawyerContact = "İletişim bilgisi en fazla 200 karakter olabilir.";

  const date = parseDateInput(raw.assignedDate);
  if (!date) errors.assignedDate = "Geçerli bir tarih girin.";

  const costMinor = parseTryToMinor(raw.cost);
  if (costMinor === null) errors.cost = "Geçerli bir tutar girin. Örnek: 1.250,50 (en az 0).";

  if (Object.keys(errors).length > 0 || !date || costMinor === null) return { ok: false, errors };
  return {
    ok: true,
    value: {
      periodId,
      lawyerName,
      lawyerContact: contactRaw === "" ? null : contactRaw,
      // Turkey has no daylight saving time (UTC+3 all year), so midnight Turkey time is stable.
      assignedAt: `${date}T00:00:00+03:00`,
      costMinor,
    },
  };
}
