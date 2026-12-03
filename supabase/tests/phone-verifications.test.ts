import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping phone_verifications tests.\n");
}

const USER = "00000000-0000-0000-0000-00000000000a";
const ROW = "50000000-0000-0000-0000-00000000000a";

describe.skipIf(!enabled)("phone_verifications is server only", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id, email) values ($1,'a@x.test')", [USER]);
    await q(
      `insert into public.phone_verifications (id, user_id, phone_e164, code_hash, expires_at)
       values ($1,$2,'+447700900123','deadbeef', now() + interval '10 minutes')`,
      [ROW, USER],
    );
  });

  afterAll(async () => {
    await db?.close();
  });

  it("has RLS enabled and no policies", async () => {
    const t = await q("select relrowsecurity from pg_class where oid='public.phone_verifications'::regclass");
    expect(t.rows[0].relrowsecurity).toBe(true);
    const p = await q("select 1 from pg_policies where tablename='phone_verifications'");
    expect(p.rowCount).toBe(0);
  });

  it("applies defaults", async () => {
    const r = await q("select attempts, consumed_at, created_at from public.phone_verifications where id=$1", [ROW]);
    expect(r.rows[0].attempts).toBe(0);
    expect(r.rows[0].consumed_at).toBeNull();
    expect(r.rows[0].created_at).toBeInstanceOf(Date);
  });

  it("rejects a malformed phone number", async () => {
    const code = await db.as("postgres", () =>
      db.errorCode(() =>
        q(
          `insert into public.phone_verifications (user_id, phone_e164, code_hash, expires_at)
           values ($1,'0770 090','x', now())`,
          [USER],
        ),
      ),
    );
    expect(code).toBe("23514");
  });

  it("cascades on user deletion", async () => {
    await db.as("postgres", async () => {
      await q("delete from auth.users where id=$1", [USER]);
      const r = await q("select 1 from public.phone_verifications");
      expect(r.rowCount).toBe(0);
    });
  });

  const statements: [string, string][] = [
    ["select", "select * from public.phone_verifications"],
    [
      "insert",
      `insert into public.phone_verifications (user_id, phone_e164, code_hash, expires_at)
       values ('${USER}','+447700900123','x', now())`,
    ],
    ["update", "update public.phone_verifications set attempts = 99"],
    ["delete", "delete from public.phone_verifications"],
  ];

  describe.each([
    ["anon", "anon"],
    ["authenticated", USER],
  ])("%s", (_name, who) => {
    it.each(statements)("cannot %s", async (_op, sql) => {
      await db.as(who, async () => {
        expect(await db.errorCode(() => q(sql))).toBe("42501");
      });
    });
  });

  it("service_role can read and write", async () => {
    await db.as("service_role", async () => {
      const r = await q("select count(*)::int as n from public.phone_verifications");
      expect(r.rows[0].n).toBeGreaterThanOrEqual(0);
      const u = await q("update public.phone_verifications set attempts = attempts + 1");
      expect(u.rowCount).toBeGreaterThanOrEqual(0);
    });
  });
});
