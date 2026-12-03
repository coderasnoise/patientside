import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping sample package tests.\n");
}

const INACTIVE = "a0000000-0000-0000-0000-0000000000ff";

describe.skipIf(!enabled)("sample package seed", () => {
  let db: TestDb;
  const seed = () =>
    db.client.query(readFileSync(join(process.cwd(), "supabase/seed/sample_packages.sql"), "utf8"));

  beforeAll(async () => {
    db = await createTestDb();
    await seed();
    await db.client.query(
      `insert into public.packages (id, name, duration_days, active) values ($1,'SAMPLE – Hidden',7,false)`,
      [INACTIVE],
    );
    await db.client.query(
      `insert into public.package_prices (package_id, currency, amount_minor) values ($1,'GBP',100)`,
      [INACTIVE],
    );
  });
  afterAll(async () => {
    await db?.close();
  });

  it("is idempotent", async () => {
    await seed();
    const r = await db.client.query(
      "select (select count(*) from public.packages where name like 'SAMPLE – %' and active)::int p, (select count(*) from public.package_prices)::int pp",
    );
    expect(r.rows[0]).toEqual({ p: 3, pp: 10 });
  });

  it("anon reads the active sample packages with GBP, EUR and TRY prices", async () => {
    await db.as("anon", async () => {
      const pk = await db.client.query(
        "select id, name, duration_days from public.packages order by name",
      );
      expect(pk.rows.map((r) => r.name)).toEqual([
        "SAMPLE – Standard",
        "SAMPLE – Starter",
        "SAMPLE – With lawyer",
      ]);
      expect(pk.rows.map((r) => r.duration_days).sort()).toEqual([14, 30, 30]);
      const pr = await db.client.query(
        "select package_id, currency from public.package_prices where package_id <> $1",
        [INACTIVE],
      );
      expect(pr.rowCount).toBe(9);
      for (const c of ["GBP", "EUR", "TRY"]) {
        expect(pr.rows.filter((r) => r.currency === c)).toHaveLength(3);
      }
    });
  });

  it("hides the inactive package and its prices from anon", async () => {
    await db.as("anon", async () => {
      const pk = await db.client.query("select 1 from public.packages where id = $1", [INACTIVE]);
      expect(pk.rowCount).toBe(0);
      const pr = await db.client.query("select 1 from public.package_prices where package_id = $1", [
        INACTIVE,
      ]);
      expect(pr.rowCount).toBe(0);
    });
  });
});
