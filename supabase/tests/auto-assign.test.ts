import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping auto-assign tests.\n");
}

const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const E1 = id(1);
const E2 = id(2);
const E3 = id(3);
const A1 = id(101);
const A2 = id(102);

describe.skipIf(!enabled)("pick_advisor / automatic assignment in settle_payment_success", () => {
  let db: TestDb;
  let pkg: string;
  let seq = 0;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);

  async function reset(staff: Array<[string, "employee" | "admin", boolean]>) {
    await q("delete from public.service_periods");
    await q("delete from public.payments");
    await q("delete from public.contacts");
    await q("alter table public.staff disable trigger staff_guard");
    await q("delete from public.staff");
    for (const [uid, role, active] of staff) {
      await q("insert into public.staff (user_id, full_name, role, active) values ($1,$2,$3,$4)", [
        uid,
        `Staff ${uid.slice(-3)}`,
        role,
        active,
      ]);
    }
    await q("alter table public.staff enable trigger staff_guard");
  }

  async function mk(contact?: string) {
    seq += 1;
    const c = contact ?? randomUUID();
    if (!contact) {
      await q("insert into public.contacts (id, phone_e164, status) values ($1,$2,'lead')", [
        c,
        `+4477008${String(10000 + seq)}`,
      ]);
    }
    const pay = randomUUID();
    await q(
      `insert into public.payments (id, contact_id, package_id, currency, amount_minor, status)
       values ($1,$2,$3,'GBP',10000,'pending')`,
      [pay, c, pkg],
    );
    return { contact: c, pay };
  }
  const settle = async (pay: string) =>
    (await q("select public.settle_payment_success($1,$2) as r", [pay, `pid-${randomUUID()}`])).rows[0].r as {
      status: string;
      service_period_id: string;
    };
  const advisorOf = async (pay: string) =>
    (await q("select advisor_staff_id a from public.service_periods where payment_id=$1", [pay])).rows[0]?.a ?? null;
  const settleNew = async () => {
    const { pay } = await mk();
    await settle(pay);
    return advisorOf(pay);
  };
  const pick = async () => (await q("select public.pick_advisor() as a")).rows[0].a as string | null;

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id) select unnest($1::uuid[])", [[E1, E2, E3, A1, A2]]);
    pkg = (await q("insert into public.packages (name, duration_days) values ('P', 30) returning id")).rows[0].id;
  });
  afterAll(async () => {
    await db?.close();
  });

  it("three settlements with three employees give three different advisors; the 4th goes to the oldest assignment", async () => {
    await reset([[E1, "employee", true], [E2, "employee", true], [E3, "employee", true]]);
    const a = await settleNew();
    const b = await settleNew();
    const c = await settleNew();
    expect(new Set([a, b, c]).size).toBe(3);
    expect([a, b, c].sort()).toEqual([E1, E2, E3]);
    // all three have load 1: the one assigned first (a) has the oldest assignment
    expect(await settleNew()).toBe(a);
  });

  it("the fewest ACTIVE periods wins (completed periods do not count)", async () => {
    await reset([[E1, "employee", true], [E2, "employee", true]]);
    const a = await settleNew(); // someone
    const other = a === E1 ? E2 : E1;
    await q("update public.service_periods set status='completed' where advisor_staff_id=$1", [a]);
    // a has 0 active, other has 0 active, but a was assigned most recently -> other is older (never assigned)
    expect(await settleNew()).toBe(other);
  });

  it("skips inactive staff and admins while an employee exists", async () => {
    await reset([[E1, "employee", false], [E2, "employee", true], [A1, "admin", true]]);
    expect(await settleNew()).toBe(E2);
    expect(await settleNew()).toBe(E2);
  });

  it("falls back to admins when there is no active employee", async () => {
    await reset([[E1, "employee", false], [A1, "admin", true], [A2, "admin", true]]);
    const a = await settleNew();
    const b = await settleNew();
    expect([a, b].sort()).toEqual([A1, A2]);
  });

  it("returns null when nobody is active (the period is still created)", async () => {
    await reset([[E1, "employee", false], [A1, "admin", false]]);
    expect(await pick()).toBeNull();
    const { pay } = await mk();
    const r = await settle(pay);
    expect(r.status).toBe("settled");
    expect(await advisorOf(pay)).toBeNull();
  });

  it("reuses the advisor of an existing ACTIVE period of the same contact", async () => {
    await reset([[E1, "employee", true], [E2, "employee", true]]);
    const first = await mk();
    await settle(first.pay);
    const adv = await advisorOf(first.pay);
    // make the other employee less loaded than adv would be: reuse must still win
    const second = await mk(first.contact);
    await settle(second.pay);
    expect(await advisorOf(second.pay)).toBe(adv);
  });

  it("does not reuse the advisor of a completed period, or of one who became inactive", async () => {
    await reset([[E1, "employee", true], [E2, "employee", true]]);
    const first = await mk();
    await settle(first.pay);
    const adv = (await advisorOf(first.pay)) as string;
    const other = adv === E1 ? E2 : E1;
    await q("update public.service_periods set status='completed' where payment_id=$1", [first.pay]);
    const second = await mk(first.contact);
    await settle(second.pay);
    expect(await advisorOf(second.pay)).toBe(other); // fewer active periods now (0 vs 0, other never... older)
    await q("update public.staff set active=false where user_id=$1", [other]);
    const third = await mk(first.contact);
    await settle(third.pay);
    // the active period's advisor (other) is inactive -> a fresh pick
    expect(await advisorOf(third.pay)).toBe(adv);
  });

  it("an idempotent re-settle does not change the advisor or pick again", async () => {
    await reset([[E1, "employee", true], [E2, "employee", true]]);
    const { pay } = await mk();
    const pid = "pid-idem";
    await q("select public.settle_payment_success($1,$2)", [pay, pid]);
    const adv = await advisorOf(pay);
    const again = (await q("select public.settle_payment_success($1,$2) as r", [pay, pid])).rows[0].r;
    expect(again.status).toBe("already_settled");
    expect(await advisorOf(pay)).toBe(adv);
    expect((await q("select count(*)::int n from public.service_periods")).rows[0].n).toBe(1);
  });

  it("does not touch sales_staff_id", async () => {
    await reset([[E1, "employee", true]]);
    const { pay } = await mk();
    await settle(pay);
    const row = (await q("select sales_staff_id from public.service_periods where payment_id=$1", [pay])).rows[0];
    expect(row.sales_staff_id).toBeNull();
  });

  it("concurrent settlements of two payments from two connections pick different advisors", async () => {
    await reset([[E1, "employee", true], [E2, "employee", true]]);
    const a = await mk();
    const b = await mk();
    const c1 = new Client({ connectionString: db.url });
    const c2 = new Client({ connectionString: db.url });
    await Promise.all([c1.connect(), c2.connect()]);
    try {
      const run = (c: Client, p: string) =>
        c.query("select public.settle_payment_success($1,$2) as r", [p, `pid-${randomUUID()}`]);
      const [r1, r2] = await Promise.all([run(c1, a.pay), run(c2, b.pay)]);
      expect([r1.rows[0].r.status, r2.rows[0].r.status]).toEqual(["settled", "settled"]);
      const advA = await advisorOf(a.pay);
      const advB = await advisorOf(b.pay);
      expect(advA).not.toBeNull();
      expect(advB).not.toBeNull();
      expect(advA).not.toBe(advB);
    } finally {
      await Promise.all([c1.end(), c2.end()]);
    }
  });

  it("pick_advisor is executable by service_role only", async () => {
    await reset([[E1, "employee", true]]);
    await db.as("service_role", async () => {
      expect(await pick()).toBe(E1);
    });
    for (const who of ["anon", E1] as const) {
      await db.as(who, async () => {
        expect(await db.errorCode(() => q("select public.pick_advisor()"))).toBe("42501");
      });
    }
  });
});
