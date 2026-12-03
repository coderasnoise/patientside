import { describe, expect, it } from "vitest";
import { NOT_FOUND_OR_DENIED, mapAdminRow, savePackage } from "./admin";
import type { PackageInput } from "./validation";

type Result = { data?: unknown; error?: { code?: string; message?: string } | null };
type Call = { table: string; op: string; args: unknown[] };

// Scripted fake of the supabase-js query builder: each chain ends in a thenable (or single()).
function fakeDb(script: (call: Call) => Result) {
  const calls: Call[] = [];
  const db = {
    from(table: string) {
      let op = "select";
      const args: unknown[] = [];
      const builder: Record<string, unknown> = {};
      const finish = (): Promise<Result> => {
        const call = { table, op, args: [...args] };
        calls.push(call);
        return Promise.resolve({ data: null, error: null, ...script(call) });
      };
      for (const m of ["insert", "update", "upsert", "delete"]) {
        builder[m] = (...a: unknown[]) => {
          op = m;
          args.push(...a);
          return builder;
        };
      }
      for (const m of ["select", "eq", "in"]) {
        builder[m] = (...a: unknown[]) => {
          args.push(m, ...a);
          return builder;
        };
      }
      builder.single = finish;
      builder.then = (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => finish().then(res, rej);
      return builder;
    },
  };
  return { db, calls };
}

const ID = "11111111-1111-4111-8111-111111111111";
const input: PackageInput = {
  name: "Care",
  description: null,
  durationDays: 30,
  active: true,
  prices: { GBP: 10000, EUR: 11000 },
  removeCurrencies: ["TRY"],
};

describe("savePackage", () => {
  it("creates the package then upserts prices, without deleting anything", async () => {
    const { db, calls } = fakeDb((c) => (c.op === "insert" ? { data: { id: ID } } : {}));
    expect(await savePackage(db, null, input)).toEqual({ ok: true, id: ID });
    expect(calls.map((c) => `${c.table}:${c.op}`)).toEqual(["packages:insert", "package_prices:upsert"]);
    const rows = calls[1].args[0] as { currency: string; amount_minor: number }[];
    expect(rows.map((r) => [r.currency, r.amount_minor])).toEqual([["GBP", 10000], ["EUR", 11000]]);
  });

  it("on update upserts set prices and deletes the emptied currencies", async () => {
    const { db, calls } = fakeDb((c) => (c.op === "update" ? { data: [{ id: ID }] } : {}));
    expect(await savePackage(db, ID, input)).toEqual({ ok: true, id: ID });
    expect(calls.map((c) => `${c.table}:${c.op}`)).toEqual(["packages:update", "package_prices:upsert", "package_prices:delete"]);
    expect(calls[2].args).toContainEqual(["TRY"]);
  });

  it("never deletes a package on update, only prices", async () => {
    const { db, calls } = fakeDb((c) => (c.op === "update" ? { data: [{ id: ID }] } : {}));
    await savePackage(db, ID, input);
    expect(calls.filter((c) => c.table === "packages" && c.op === "delete")).toHaveLength(0);
  });

  it("an employee's update matches 0 rows under RLS and is reported as denied", async () => {
    const { db, calls } = fakeDb((c) => (c.op === "update" ? { data: [] } : {}));
    expect(await savePackage(db, ID, input)).toEqual({ ok: false, error: NOT_FOUND_OR_DENIED });
    expect(calls).toHaveLength(1); // prices untouched
  });

  it("shows a Turkish message when RLS refuses an insert", async () => {
    const { db } = fakeDb(() => ({ error: { code: "42501", message: "new row violates row-level security policy" } }));
    expect(await savePackage(db, null, input)).toEqual({ ok: false, error: "Bu işlem için yetkiniz yok." });
  });

  it("removes a just-created package when its prices cannot be saved", async () => {
    const { db, calls } = fakeDb((c) => {
      if (c.op === "insert") return { data: { id: ID } };
      if (c.op === "upsert") return { error: { code: "23514", message: "check" } };
      return {};
    });
    const r = await savePackage(db, null, input);
    expect(r.ok).toBe(false);
    expect(calls.at(-1)).toMatchObject({ table: "packages", op: "delete" });
  });

  it("rejects a malformed id without touching the database", async () => {
    const { db, calls } = fakeDb(() => ({}));
    expect(await savePackage(db, "not-a-uuid", input)).toEqual({ ok: false, error: NOT_FOUND_OR_DENIED });
    expect(calls).toHaveLength(0);
  });
});

describe("mapAdminRow", () => {
  it("keeps the active flag and drops unusable price rows", () => {
    const p = mapAdminRow({
      id: ID,
      name: "n",
      description: null,
      duration_days: 5,
      active: false,
      package_prices: [
        { currency: "GBP", amount_minor: 100 },
        { currency: "USD", amount_minor: 100 },
        { currency: "EUR", amount_minor: 0 },
      ],
    });
    expect(p.active).toBe(false);
    expect(p.prices).toEqual({ GBP: 100 });
  });
});
