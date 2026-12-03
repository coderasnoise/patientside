import { cacheLife, cacheTag } from "next/cache";
import { PACKAGES_TAG } from "@/lib/content/tags";
import { createAnonClient } from "@/lib/supabase/anon";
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

// The public catalogue for /packages: same data as getActivePackages, read with the anonymous key
// (no cookies, so it can be cached) and cached until an admin edits a package or price
// (updateTag(PACKAGES_TAG) in the panel actions). Throws on a database error; errors are never cached.
// NEVER use this for the charged amount: checkout reads getPackagePrice, which is not cached.
export async function getPublicPackages(): Promise<PackageInfo[]> {
  "use cache";
  cacheTag(PACKAGES_TAG);
  cacheLife({ stale: 30, revalidate: 3600, expire: 86400 });

  const supabase = createAnonClient();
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
