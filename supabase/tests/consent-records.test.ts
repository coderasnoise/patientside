import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping consent_records tests.\n");
}

const A = "00000000-0000-0000-0000-0000000000a1";
const B = "00000000-0000-0000-0000-0000000000b1";
const STAFF = "00000000-0000-0000-0000-0000000000c1";

describe.skipIf(!enabled)("consent_records", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  const insert = `insert into public.consent_records (user_id, kind, granted, text_version) values ($1,'service_messages',true,'v')`;

  beforeAll(async () => {
    db = await createTestDb();
    for (const [id, e] of [[A, "a"], [B, "b"], [STAFF, "s"]]) {
      await q("insert into auth.users (id, email) values ($1,$2)", [id, `${e}@x.test`]);
    }
    await q("insert into public.staff (user_id, role) values ($1,'employee')", [STAFF]);
    await q(`insert into public.consent_records (user_id, kind, granted, text_version) values
      ($1,'no_refund_immediate_start',true,'v'), ($2,'payment_followup',false,'v')`, [A, B]);
  });
  afterAll(async () => {
    await db?.close();
  });

  it("has RLS enabled", async () => {
    const t = await q("select relrowsecurity from pg_class where oid='public.consent_records'::regclass");
    expect(t.rows[0].relrowsecurity).toBe(true);
  });

  it("patient reads only own rows", async () => {
    await db.as(A, async () => {
      const r = await q("select user_id from public.consent_records");
      expect(r.rows.map((x) => x.user_id)).toEqual([A]);
    });
  });

  it("patient cannot insert, update or delete", async () => {
    await db.as(A, async () => {
      expect(await db.errorCode(() => q(insert, [A]))).toBe("42501");
      expect(await db.errorCode(() => q("update public.consent_records set granted=false"))).toBe("42501");
      expect(await db.errorCode(() => q("delete from public.consent_records"))).toBe("42501");
    });
  });

  it("staff reads all rows but cannot write", async () => {
    await db.as(STAFF, async () => {
      expect((await q("select 1 from public.consent_records")).rowCount).toBe(2);
      expect(await db.errorCode(() => q(insert, [STAFF]))).toBe("42501");
    });
  });

  it("anon has no access", async () => {
    await db.as("anon", async () => {
      expect(await db.errorCode(() => q("select 1 from public.consent_records"))).toBe("42501");
    });
  });

  it("service_role can insert", async () => {
    await db.as("service_role", async () => {
      const r = await q(`${insert} returning created_at`, [A]);
      expect(r.rowCount).toBe(1);
    });
  });
});
