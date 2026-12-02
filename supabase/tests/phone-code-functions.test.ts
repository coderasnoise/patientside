import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping phone code function tests.\n");
}

const U1 = "00000000-0000-0000-0000-0000000000a1";
const U2 = "00000000-0000-0000-0000-0000000000a2";
const U3 = "00000000-0000-0000-0000-0000000000a3";
const PHONE = "+447700900123";

describe.skipIf(!enabled)("start_phone_code / verify_phone_code", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);

  // Runs fn as service_role in a rolled-back transaction with the fixtures present.
  const svc = <T>(fn: () => Promise<T>) =>
    db.as("service_role", async () => fn());

  const start = async (user: string, hash = "h1", phone = PHONE, expires?: string) => {
    const r = await q("select public.start_phone_code($1,$2,$3, coalesce($4::timestamptz, now() + interval '10 minutes')) as r", [
      user,
      phone,
      hash,
      expires ?? null,
    ]);
    return r.rows[0].r as Record<string, unknown>;
  };
  const verify = async (user: string, hash: string, phone = PHONE) => {
    const r = await q("select public.verify_phone_code($1,$2,$3) as r", [user, phone, hash]);
    return r.rows[0].r as Record<string, unknown>;
  };
  // Make existing codes of a user look older so rate limits do not interfere.
  const age = (user: string, interval: string) =>
    q("update public.phone_verifications set created_at = created_at - $2::interval where user_id=$1", [user, interval]);

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id, email) values ($1,'u1@x.test'),($2,'u2@x.test'),($3,'u3@x.test')", [U1, U2, U3]);
  });

  afterAll(async () => {
    await db?.close();
  });

  describe("start_phone_code", () => {
    it("sends: inserts a row and returns its id", () =>
      svc(async () => {
        const r = await start(U1);
        expect(r.status).toBe("sent");
        const row = await q("select * from public.phone_verifications where id=$1", [r.id]);
        expect(row.rows[0]).toMatchObject({ user_id: U1, phone_e164: PHONE, code_hash: "h1", attempts: 0, consumed_at: null });
      }));

    it("a resend invalidates the previous code", () =>
      svc(async () => {
        await start(U1, "old");
        await age(U1, "2 minutes");
        expect((await start(U1, "new")).status).toBe("sent");
        expect(await verify(U1, "old")).toMatchObject({ status: "wrong" });
        expect(await verify(U1, "new")).toEqual({ status: "ok" });
      }));

    it("rate limits a second send within 60 s without inserting", () =>
      svc(async () => {
        await start(U1);
        const r = await start(U1, "h2");
        expect(r.status).toBe("rate_limited");
        expect(r.retry_after_seconds).toBeGreaterThan(55);
        expect(r.retry_after_seconds).toBeLessThanOrEqual(60);
        const n = await q("select count(*)::int n from public.phone_verifications where user_id=$1", [U1]);
        expect(n.rows[0].n).toBe(1);
      }));

    it("allows a send after 60 s", () =>
      svc(async () => {
        await start(U1);
        await age(U1, "61 seconds");
        expect((await start(U1, "h2")).status).toBe("sent");
      }));

    it("rate limits the 6th send within an hour and reports when it frees up", () =>
      svc(async () => {
        for (let i = 0; i < 5; i++) {
          expect((await start(U1, `h${i}`)).status).toBe("sent");
          await age(U1, "5 minutes");
        }
        // five sends, aged 5..25 min; the oldest of them frees up in ~35 min.
        const r = await start(U1, "h6");
        expect(r.status).toBe("rate_limited");
        expect(r.retry_after_seconds as number).toBeGreaterThan(34 * 60);
        expect(r.retry_after_seconds as number).toBeLessThanOrEqual(35 * 60);
        // Once the window moves on, sending works again.
        await age(U1, "40 minutes");
        expect((await start(U1, "h7")).status).toBe("sent");
      }));

    it("limits are per user", () =>
      svc(async () => {
        await start(U1);
        expect((await start(U2)).status).toBe("sent");
      }));
  });

  describe("verify_phone_code", () => {
    it("happy path: ok, consumes the code and creates a lead contact", () =>
      svc(async () => {
        await start(U1, "good");
        expect(await verify(U1, "good")).toEqual({ status: "ok" });
        const c = await q("select * from public.contacts where user_id=$1", [U1]);
        expect(c.rows).toHaveLength(1);
        expect(c.rows[0]).toMatchObject({ phone_e164: PHONE, email: "u1@x.test", status: "lead" });
        expect(c.rows[0].phone_verified_at).toBeInstanceOf(Date);
        const v = await q("select consumed_at from public.phone_verifications where user_id=$1", [U1]);
        expect(v.rows[0].consumed_at).not.toBeNull();
      }));

    it("a consumed code cannot be reused", () =>
      svc(async () => {
        await start(U1, "good");
        await verify(U1, "good");
        expect(await verify(U1, "good")).toEqual({ status: "no_code" });
      }));

    it("no_code when nothing was sent or for another phone", () =>
      svc(async () => {
        expect(await verify(U1, "x")).toEqual({ status: "no_code" });
        await start(U1, "good");
        expect(await verify(U1, "good", "+447700900999")).toEqual({ status: "no_code" });
      }));

    it("expired", () =>
      svc(async () => {
        await start(U1, "good", PHONE, "2000-01-01T00:00:00Z");
        expect(await verify(U1, "good")).toEqual({ status: "expired" });
        const c = await q("select 1 from public.contacts where user_id=$1", [U1]);
        expect(c.rowCount).toBe(0);
      }));

    it("wrong code counts attempts; the 5th wrong locks and the right code is then refused", () =>
      svc(async () => {
        await start(U1, "good");
        for (const left of [4, 3, 2, 1, 0]) {
          expect(await verify(U1, "bad")).toEqual({ status: "wrong", remaining_attempts: left });
        }
        expect(await verify(U1, "bad")).toEqual({ status: "locked" });
        expect(await verify(U1, "good")).toEqual({ status: "locked" });
        const c = await q("select 1 from public.contacts where user_id=$1", [U1]);
        expect(c.rowCount).toBe(0);
      }));

    it("a right code after some wrong attempts still works", () =>
      svc(async () => {
        await start(U1, "good");
        await verify(U1, "bad");
        expect(await verify(U1, "good")).toEqual({ status: "ok" });
      }));

    it("links an existing lead contact (user_id null) and keeps its email", () =>
      svc(async () => {
        await q("insert into public.contacts (phone_e164, email, full_name) values ($1,'lead@x.test','Lead Person')", [PHONE]);
        await start(U1, "good");
        expect(await verify(U1, "good")).toEqual({ status: "ok" });
        const c = await q("select * from public.contacts where phone_e164=$1", [PHONE]);
        expect(c.rows).toHaveLength(1);
        expect(c.rows[0]).toMatchObject({ user_id: U1, email: "lead@x.test", full_name: "Lead Person" });
        expect(c.rows[0].phone_verified_at).toBeInstanceOf(Date);
      }));

    it("fills a missing email on the lead contact from auth.users", () =>
      svc(async () => {
        await q("insert into public.contacts (phone_e164) values ($1)", [PHONE]);
        await start(U1, "good");
        await verify(U1, "good");
        const c = await q("select email from public.contacts where phone_e164=$1", [PHONE]);
        expect(c.rows[0].email).toBe("u1@x.test");
      }));

    it("sets the phone on the user's existing contact without a phone", () =>
      svc(async () => {
        await q("insert into public.contacts (user_id, full_name) values ($1,'Has Contact')", [U1]);
        await start(U1, "good");
        expect(await verify(U1, "good")).toEqual({ status: "ok" });
        const c = await q("select * from public.contacts where user_id=$1", [U1]);
        expect(c.rows).toHaveLength(1);
        expect(c.rows[0]).toMatchObject({ phone_e164: PHONE, full_name: "Has Contact" });
        expect(c.rows[0].phone_verified_at).toBeInstanceOf(Date);
      }));

    it("phone_in_use: does not link, does not consume, does not touch the other contact", () =>
      svc(async () => {
        await q("insert into public.contacts (user_id, phone_e164, email) values ($1,$2,'u2@x.test')", [U2, PHONE]);
        await start(U1, "good");
        expect(await verify(U1, "good")).toEqual({ status: "phone_in_use" });
        const v = await q("select consumed_at, attempts from public.phone_verifications where user_id=$1", [U1]);
        expect(v.rows[0].consumed_at).toBeNull();
        expect(v.rows[0].attempts).toBe(0);
        const c = await q("select user_id from public.contacts where phone_e164=$1", [PHONE]);
        expect(c.rows[0].user_id).toBe(U2);
        const own = await q("select 1 from public.contacts where user_id=$1", [U1]);
        expect(own.rowCount).toBe(0);
      }));

    it("a lead contact plus a separate contact of the same user is not merged automatically", () =>
      svc(async () => {
        await q("insert into public.contacts (phone_e164) values ($1)", [PHONE]);
        await q("insert into public.contacts (user_id) values ($1)", [U1]);
        await start(U1, "good");
        expect(await verify(U1, "good")).toEqual({ status: "phone_in_use" });
        const v = await q("select consumed_at from public.phone_verifications where user_id=$1", [U1]);
        expect(v.rows[0].consumed_at).toBeNull();
      }));
  });

  describe("privileges", () => {
    const calls: [string, string][] = [
      ["start_phone_code", `select public.start_phone_code('${U1}','${PHONE}','h', now())`],
      ["verify_phone_code", `select public.verify_phone_code('${U1}','${PHONE}','h')`],
    ];
    describe.each([
      ["anon", "anon"],
      ["authenticated", U1],
    ])("%s", (_n, who) => {
      it.each(calls)("cannot execute %s", async (_fn, sql) => {
        await db.as(who, async () => {
          expect(await db.errorCode(() => q(sql))).toBe("42501");
        });
      });
    });

    it("service_role can execute both", () =>
      svc(async () => {
        expect((await start(U1)).status).toBe("sent");
        expect((await verify(U1, "nope")).status).toBe("wrong");
      }));

    it("both are SECURITY DEFINER with an empty search_path", async () => {
      const r = await q(
        `select proname, prosecdef, proconfig from pg_proc
          where proname in ('start_phone_code','verify_phone_code') order by proname`,
      );
      expect(r.rows).toHaveLength(2);
      for (const row of r.rows) {
        expect(row.prosecdef).toBe(true);
        expect(row.proconfig).toContain('search_path=""');
      }
    });
  });

  describe("concurrency", () => {
    it("two parallel start_phone_code calls for one user: exactly one is sent", async () => {
      const a = new Client({ connectionString: db.url });
      const b = new Client({ connectionString: db.url });
      await Promise.all([a.connect(), b.connect()]);
      try {
        await Promise.all([a, b].map((c) => c.query("set role service_role")));
        for (let round = 0; round < 5; round++) {
          const user = `00000000-0000-0000-0000-00000000c0${round}0`;
          await q("insert into auth.users (id, email) values ($1,$2)", [user, `c${round}@x.test`]);
          const sql = "select public.start_phone_code($1,$2,$3, now() + interval '10 minutes') as r";
          const [ra, rb] = await Promise.all([
            a.query(sql, [user, PHONE, "ha"]),
            b.query(sql, [user, PHONE, "hb"]),
          ]);
          const statuses = [ra.rows[0].r.status, rb.rows[0].r.status].sort();
          expect(statuses).toEqual(["rate_limited", "sent"]);
          const n = await q("select count(*)::int n from public.phone_verifications where user_id=$1", [user]);
          expect(n.rows[0].n).toBe(1);
          const open = await q("select count(*)::int n from public.phone_verifications where user_id=$1 and consumed_at is null", [user]);
          expect(open.rows[0].n).toBe(1);
        }
      } finally {
        await Promise.all([a.end(), b.end()]);
      }
    });
  });
});
