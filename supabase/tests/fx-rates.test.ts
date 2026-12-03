import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping fx_rates tests.\n");
}

const ADMIN = "00000000-0000-0000-0000-0000000000a1";
const EMP = "00000000-0000-0000-0000-0000000000e1";
const PATIENT = "00000000-0000-0000-0000-0000000000b1";

describe.skipIf(!enabled)("fx_rates RLS", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id) values ($1),($2),($3)", [ADMIN, EMP, PATIENT]);
    await q("insert into public.staff (user_id, full_name, role) values ($1,'A','admin'),($2,'E','employee')", [ADMIN, EMP]);
    await q("insert into public.contacts (user_id, full_name, status) values ($1,'P','patient')", [PATIENT]);
    await q("insert into public.fx_rates (rate_date, currency, try_per_unit) values ('2026-03-02','GBP',42.5)");
  });
  afterAll(async () => {
    await db?.close();
  });

  it("an admin reads the rates", async () => {
    await db.as(ADMIN, async () => {
      const r = await q("select currency, try_per_unit::text as r, source from public.fx_rates");
      expect(r.rows).toEqual([{ currency: "GBP", r: "42.500000", source: "tcmb" }]);
    });
  });

  it("employee, patient and anon do not read them", async () => {
    for (const who of [EMP, PATIENT]) {
      await db.as(who, async () => {
        expect((await q("select * from public.fx_rates")).rowCount).toBe(0);
      });
    }
    await db.as("anon", async () => {
      expect(await db.errorCode(() => q("select * from public.fx_rates"))).toBe("42501");
    });
  });

  it("service_role writes (insert and upsert)", async () => {
    await db.as("service_role", async () => {
      await q("insert into public.fx_rates (rate_date, currency, try_per_unit) values ('2026-03-03','EUR',37.1)");
      await q(
        `insert into public.fx_rates (rate_date, currency, try_per_unit) values ('2026-03-03','EUR',37.2)
         on conflict (rate_date, currency) do update set try_per_unit = excluded.try_per_unit`,
      );
      expect((await q("select try_per_unit::text as r from public.fx_rates where currency='EUR'")).rows[0].r).toBe("37.200000");
    });
  });

  it("an admin may insert and update only manual rows", async () => {
    await db.as(ADMIN, async () => {
      await q("insert into public.fx_rates (rate_date, currency, try_per_unit, source) values ('2026-03-04','GBP',43,'manual')");
      expect(
        await db.errorCode(() =>
          q("insert into public.fx_rates (rate_date, currency, try_per_unit, source) values ('2026-03-05','GBP',43,'tcmb')"),
        ),
      ).toBe("42501");
      expect(
        (await q("update public.fx_rates set try_per_unit = 44, source = 'manual' where rate_date = '2026-03-02'")).rowCount,
      ).toBe(1);
      expect(await db.errorCode(() => q("update public.fx_rates set source = 'tcmb' where rate_date = '2026-03-02'"))).toBe("42501");
      expect(await db.errorCode(() => q("delete from public.fx_rates"))).toBe("42501");
    });
  });

  it("employee, patient and anon cannot write", async () => {
    for (const who of [EMP, PATIENT]) {
      await db.as(who, async () => {
        expect(
          await db.errorCode(() =>
            q("insert into public.fx_rates (rate_date, currency, try_per_unit, source) values ('2026-03-06','GBP',43,'manual')"),
          ),
        ).toBe("42501");
        expect((await q("update public.fx_rates set try_per_unit = 1 where currency = 'GBP'")).rowCount).toBe(0);
      });
    }
    await db.as("anon", async () => {
      expect(
        await db.errorCode(() => q("insert into public.fx_rates (rate_date, currency, try_per_unit) values ('2026-03-06','GBP',43)")),
      ).toBe("42501");
    });
  });

  it("rejects TRY rows and non-positive rates", async () => {
    await db.as("postgres", async () => {
      expect(await db.errorCode(() => q("insert into public.fx_rates (rate_date, currency, try_per_unit) values ('2026-03-07','TRY',1)"))).toBe("23514");
      expect(await db.errorCode(() => q("insert into public.fx_rates (rate_date, currency, try_per_unit) values ('2026-03-07','GBP',0)"))).toBe("23514");
    });
  });

  it("payments.settled_try_minor exists, is nullable and null by default", async () => {
    const r = await q(
      "select is_nullable, data_type from information_schema.columns where table_name='payments' and column_name='settled_try_minor'",
    );
    expect(r.rows).toEqual([{ is_nullable: "YES", data_type: "bigint" }]);
  });
});
