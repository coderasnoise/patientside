import "server-only";
import type { FxRateRow } from "@/lib/fx/rates";
import { isCurrencyCode } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { addDays, istanbulDateOf } from "@/lib/time/istanbul";
import type { MonthRange } from "./month";
import { parseMonthNumbers, type MonthNumbers } from "./summary";

// Reads with the signed-in admin's own session: admin_month_numbers and fx_rates check is_admin() themselves.

// null when the caller is not an admin or the answer cannot be parsed.
export async function getMonthNumbers(range: MonthRange): Promise<MonthNumbers | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_month_numbers", { p_from: range.from, p_to: range.to });
  if (error) throw error;
  return parseMonthNumbers(data);
}

export type StoredRate = FxRateRow & { source: string };

// Rates of the last `days` days (today included, Istanbul), newest first.
export async function listRecentRates(nowMs: number, days = 14): Promise<StoredRate[]> {
  const from = addDays(istanbulDateOf(nowMs), -(days - 1));
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fx_rates")
    .select("rate_date, currency, try_per_unit, source")
    .gte("rate_date", from)
    .order("rate_date", { ascending: false })
    .order("currency", { ascending: true });
  if (error) throw error;
  const out: StoredRate[] = [];
  for (const r of (data ?? []) as Array<Record<string, unknown>>) {
    if (typeof r.rate_date === "string" && isCurrencyCode(r.currency) && typeof r.try_per_unit === "number") {
      out.push({ rateDate: r.rate_date, currency: r.currency, tryPerUnit: r.try_per_unit, source: String(r.source) });
    }
  }
  return out;
}
