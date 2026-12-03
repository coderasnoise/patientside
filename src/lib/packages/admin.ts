import { CURRENCIES, isCurrencyCode, type CurrencyCode } from "@/lib/money";
import { STAFF_GENERIC_ERROR, staffDbErrorMessage } from "@/lib/staff/db-errors";
import { isUuid } from "./mapping";
import type { PackageInput } from "./validation";

// Admin side of the catalogue. Every function takes the SIGNED-IN USER's Supabase client so the
// admin-only RLS policies apply; an employee's writes are refused by the database.

export type AdminPackage = {
  id: string;
  name: string;
  description: string | null;
  durationDays: number;
  active: boolean;
  prices: Partial<Record<CurrencyCode, number>>;
};

type Row = {
  id: string;
  name: string;
  description: string | null;
  duration_days: number;
  active: boolean;
  package_prices: { currency: string; amount_minor: number }[] | null;
};

const SELECT = "id, name, description, duration_days, active, package_prices(currency, amount_minor)";

export function mapAdminRow(row: Row): AdminPackage {
  const prices: AdminPackage["prices"] = {};
  for (const p of row.package_prices ?? []) {
    if (isCurrencyCode(p.currency) && Number.isInteger(p.amount_minor) && p.amount_minor > 0) {
      prices[p.currency] = p.amount_minor;
    }
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    durationDays: row.duration_days,
    active: Boolean(row.active),
    prices,
  };
}

// Minimal structural type so tests can pass a fake client.
type Db = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function listAllPackages(db: Db): Promise<AdminPackage[]> {
  const { data, error } = await db
    .from("packages")
    .select(SELECT)
    .order("active", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`packages list failed: ${error.code ?? "unknown"}`);
  return ((data ?? []) as Row[]).map(mapAdminRow);
}

export async function getPackageForEdit(db: Db, id: string): Promise<AdminPackage | null> {
  if (!isUuid(id)) return null;
  const { data, error } = await db.from("packages").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(`package query failed: ${error.code ?? "unknown"}`);
  return data ? mapAdminRow(data as Row) : null;
}

export type SaveResult = { ok: true; id: string } | { ok: false; error: string };

export const NOT_FOUND_OR_DENIED = "Paket bulunamadı veya bu işlem için yetkiniz yok.";

// Creates (id null) or updates a package and its prices. Packages are never deleted here; a currency
// left empty has its price row removed. On create, a failed price write removes the new package again.
export async function savePackage(db: Db, id: string | null, input: PackageInput): Promise<SaveResult> {
  const fields = {
    name: input.name,
    description: input.description,
    duration_days: input.durationDays,
    active: input.active,
  };

  let packageId: string;
  if (id === null) {
    const { data, error } = await db.from("packages").insert(fields).select("id").single();
    if (error || !data?.id) return { ok: false, error: staffDbErrorMessage(error) };
    packageId = data.id as string;
  } else {
    if (!isUuid(id)) return { ok: false, error: NOT_FOUND_OR_DENIED };
    // RLS makes an update by a non-admin match 0 rows instead of failing, so check the result.
    const { data, error } = await db.from("packages").update(fields).eq("id", id).select("id");
    if (error) return { ok: false, error: staffDbErrorMessage(error) };
    if (!data || data.length === 0) return { ok: false, error: NOT_FOUND_OR_DENIED };
    packageId = id;
  }

  const rows = CURRENCIES.flatMap((currency) => {
    const amount = input.prices[currency];
    return amount === undefined ? [] : [{ package_id: packageId, currency, amount_minor: amount }];
  });

  if (rows.length > 0) {
    const { error } = await db.from("package_prices").upsert(rows, { onConflict: "package_id,currency" });
    if (error) return failAfterPackageWrite(db, id === null ? packageId : null, error);
  }
  if (id !== null && input.removeCurrencies.length > 0) {
    const { error } = await db
      .from("package_prices")
      .delete()
      .eq("package_id", packageId)
      .in("currency", input.removeCurrencies);
    if (error) return failAfterPackageWrite(db, null, error);
  }
  return { ok: true, id: packageId };
}

async function failAfterPackageWrite(
  db: Db,
  createdId: string | null,
  error: { code?: string; message?: string; hint?: string | null },
): Promise<SaveResult> {
  if (createdId) await db.from("packages").delete().eq("id", createdId); // best effort: nothing references it yet
  const message = staffDbErrorMessage(error);
  return {
    ok: false,
    error:
      message === STAFF_GENERIC_ERROR
        ? "Fiyatlar kaydedilemedi. Paket bilgilerini kontrol edip tekrar deneyin."
        : message,
  };
}
