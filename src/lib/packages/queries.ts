import { createClient } from "@/lib/supabase/server";
import type { CurrencyCode } from "@/lib/money";
import {
  isUuid,
  mapPackageRows,
  pickPrice,
  type PackageInfo,
  type PackagePrice,
  type PackageRow,
} from "./mapping";

export type { PackageInfo, PackagePrice };

const SELECT = "id, name, description, duration_days, created_at, package_prices(currency, amount_minor)";

// Active packages with their prices (minor units). RLS lets anon and patients
// read active rows only. Throws on a database error so callers can show an
// error state instead of an empty catalogue.
export async function getActivePackages(): Promise<PackageInfo[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("packages")
    .select(SELECT)
    .eq("active", true)
    .order("duration_days", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw new Error(`packages query failed: ${error.code ?? "unknown"}`);
  return mapPackageRows(data as unknown as PackageRow[]);
}

// The single source of the charged amount: always read from the database,
// never from the client. Returns null for an unknown/inactive package or a
// currency without a price.
export async function getPackagePrice(
  packageId: string,
  currency: CurrencyCode,
): Promise<PackagePrice | null> {
  if (!isUuid(packageId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("packages")
    .select(SELECT)
    .eq("id", packageId)
    .eq("active", true)
    .maybeSingle();
  if (error) throw new Error(`package query failed: ${error.code ?? "unknown"}`);
  if (!data) return null;
  return pickPrice(mapPackageRows([data as unknown as PackageRow])[0], currency);
}
