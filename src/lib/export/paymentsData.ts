import type { FxRateRow } from "@/lib/fx/rates";
import { isCurrencyCode } from "@/lib/money";
import type { ExportRange, PaymentExportRecord } from "./payments";

// Reads for the export, always through the signed-in admin's own session (RLS applies).
// PostgREST caps one response (1000 rows by default), so everything is read in pages.

export const PAGE_SIZE = 1000;

type Page = PromiseLike<{ data: unknown[] | null; error: unknown }>;

// The supabase-js builder is untyped here (no generated types); only this narrow shape is used.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = { from(table: string): any };

type Obj = Record<string, unknown>;
const one = (v: unknown): Obj | null => {
  const x = Array.isArray(v) ? v[0] : v;
  return typeof x === "object" && x !== null ? (x as Obj) : null;
};
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

export function toExportRecord(row: Obj): PaymentExportRecord | null {
  if (typeof row.id !== "string" || typeof row.created_at !== "string" || typeof row.amount_minor !== "number") return null;
  const contact = one(row.contacts);
  const pkg = one(row.packages);
  return {
    id: row.id,
    createdAt: row.created_at,
    paidAt: str(row.paid_at),
    providerPaymentId: str(row.provider_payment_id),
    fullName: str(contact?.full_name),
    email: str(contact?.email),
    phone: str(contact?.phone_e164),
    packageName: str(pkg?.name),
    currency: String(row.currency),
    amountMinor: row.amount_minor,
    status: String(row.status),
    disputed: row.disputed === true,
  };
}

// All fx_rates rows on or before the last day of the range (the lookup needs earlier days too).
export async function fetchRatesUpTo(client: unknown, toDate: string): Promise<FxRateRow[]> {
  const supabase = client as Loose;
  const out: FxRateRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = (await supabase
      .from("fx_rates")
      .select("rate_date, currency, try_per_unit")
      .lte("rate_date", toDate)
      .order("rate_date", { ascending: false })
      .order("currency")
      .range(offset, offset + PAGE_SIZE - 1)) as Awaited<Page>;
    if (error) throw new Error("fx_rates read failed");
    const rows = (data ?? []) as Obj[];
    for (const r of rows) {
      if (typeof r.rate_date === "string" && isCurrencyCode(r.currency) && typeof r.try_per_unit === "number") {
        out.push({ rateDate: r.rate_date, currency: r.currency, tryPerUnit: r.try_per_unit });
      }
    }
    if (rows.length < PAGE_SIZE) return out;
  }
}

// Pages of payments in the range (by paid_at, or created_at when never paid), oldest first.
export async function* paymentPages(client: unknown, range: ExportRange): AsyncGenerator<PaymentExportRecord[]> {
  const supabase = client as Loose;
  const { fromIso, toIso } = range;
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = (await supabase
      .from("payments")
      .select(
        "id, created_at, paid_at, provider_payment_id, currency, amount_minor, status, disputed, contacts(full_name, email, phone_e164), packages(name)",
      )
      .or(
        `and(paid_at.gte.${fromIso},paid_at.lt.${toIso}),and(paid_at.is.null,created_at.gte.${fromIso},created_at.lt.${toIso})`,
      )
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)) as Awaited<Page>;
    if (error) throw new Error("payments read failed");
    const rows = (data ?? []) as Obj[];
    yield rows.map(toExportRecord).filter((r): r is PaymentExportRecord => r !== null);
    if (rows.length < PAGE_SIZE) return;
  }
}
