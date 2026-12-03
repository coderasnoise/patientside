import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping complete-periods tests.\n");
}

describe.skipIf(!enabled)("complete_expired_periods", () => {
  let db: TestDb;
  let pkg: string;
  let seq = 0;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);

  async function mkContact(status = "patient", anonymized = false) {
    seq += 1;
    return (
      await q(
        `insert into public.contacts (phone_e164, status, anonymized_at) values ($1,$2, case when $3 then now() end) returning id`,
        [anonymized ? null : `+4477008${String(10000 + seq)}`, status, anonymized],
      )
    ).rows[0].id as string;
  }
  // endsInDays: negative = ended in the past; startsInDays optional (default: 30 days before the end).
  async function mkPeriod(contact: string, endsInDays: number, status = "active", startsInDays?: number) {
    const pay = randomUUID();
    await q(
      `insert into public.payments (id, contact_id, package_id, currency, amount_minor, status, provider_payment_id, paid_at)
       values ($1,$2,$3,'GBP',10000,'succeeded',$4, now())`,
      [pay, contact, pkg, `pp-${pay}`],
    );
    const id = randomUUID();
    await q(
      `insert into public.service_periods (id, contact_id, package_id, payment_id, starts_at, ends_at, status)
       values ($1,$2,$3,$4, now() + make_interval(days => $5), now() + make_interval(days => $6), $7)`,
      [id, contact, pkg, pay, startsInDays ?? endsInDays - 30, endsInDays, status],
    );
    return id;
  }
  const run = async () => (await q("select public.complete_expired_periods() as r")).rows[0].r as {
    periods_completed: number;
    contacts_completed: number;
  };
  const pStatus = async (id: string) => (await q("select status from public.service_periods where id=$1", [id])).rows[0].status;
  const cStatus = async (id: string) => (await q("select status from public.contacts where id=$1", [id])).rows[0].status;

  beforeAll(async () => {
    db = await createTestDb();
    pkg = (await q("insert into public.packages (name, duration_days) values ('P', 30) returning id")).rows[0].id;
  });
  afterAll(async () => {
    await db?.close();
  });

  it("completes an expired active period and its patient; counts are returned", async () => {
    await run(); // flush rows of earlier tests
    const c = await mkContact();
    const p = await mkPeriod(c, -1);
    expect(await run()).toEqual({ periods_completed: 1, contacts_completed: 1 });
    expect(await pStatus(p)).toBe("completed");
    expect(await cStatus(c)).toBe("completed");
  });

  it("leaves a running period and its patient untouched", async () => {
    const c = await mkContact();
    const p = await mkPeriod(c, 5);
    await run();
    expect(await pStatus(p)).toBe("active");
    expect(await cStatus(c)).toBe("patient");
  });

  it("an expired period plus a running one: only the old one completes, the contact stays patient", async () => {
    const c = await mkContact();
    const old = await mkPeriod(c, -2);
    const cur = await mkPeriod(c, 20);
    await run();
    expect(await pStatus(old)).toBe("completed");
    expect(await pStatus(cur)).toBe("active");
    expect(await cStatus(c)).toBe("patient");
  });

  it("an expired period plus a NEWER period starting in the future keeps the contact a patient", async () => {
    const c = await mkContact();
    const old = await mkPeriod(c, -1);
    const future = await mkPeriod(c, 60, "active", 10);
    await run();
    expect(await pStatus(old)).toBe("completed");
    expect(await pStatus(future)).toBe("active");
    expect(await cStatus(c)).toBe("patient");
  });

  it("never touches leads or anonymized contacts, nor patients without periods", async () => {
    const lead = await mkContact("lead");
    await mkPeriod(lead, -3);
    const anon = await mkContact("patient", true);
    await mkPeriod(anon, -3);
    const noPeriod = await mkContact("patient");
    await run();
    expect(await cStatus(lead)).toBe("lead");
    expect(await cStatus(anon)).toBe("patient");
    expect(await cStatus(noPeriod)).toBe("patient");
  });

  it("is idempotent", async () => {
    const c = await mkContact();
    await mkPeriod(c, -1);
    const first = await run();
    expect(first.periods_completed).toBeGreaterThanOrEqual(1);
    expect(await run()).toEqual({ periods_completed: 0, contacts_completed: 0 });
  });

  it("anon and authenticated cannot execute it; service_role can", async () => {
    for (const who of ["anon", "00000000-0000-0000-0000-0000000000f1"]) {
      await db.as(who, async () => {
        expect(await db.errorCode(() => q("select public.complete_expired_periods()")), who).toBe("42501");
      });
    }
    await db.as("service_role", async () => {
      expect(await db.errorCode(() => q("select public.complete_expired_periods()"))).toBeUndefined();
    });
    const r = await q(
      `select prosecdef, proconfig from pg_proc where pronamespace='public'::regnamespace and proname='complete_expired_periods'`,
    );
    expect(r.rows[0].prosecdef).toBe(true);
    expect(r.rows[0].proconfig).toContain('search_path=""');
  });

  it("a completed contact who pays again becomes a patient again", async () => {
    const c = await mkContact();
    await mkPeriod(c, -1);
    await run();
    expect(await cStatus(c)).toBe("completed");
    const pay = (
      await q(
        `insert into public.payments (contact_id, package_id, currency, amount_minor, status)
         values ($1,$2,'GBP',10000,'pending') returning id`,
        [c, pkg],
      )
    ).rows[0].id;
    const r = (await q("select public.settle_payment_success($1,$2) as r", [pay, `pid-${randomUUID()}`])).rows[0].r;
    expect(r.status).toBe("settled");
    expect(await cStatus(c)).toBe("patient");
  });

  it("retention_plan lists a contact whose only period expired over 12 months ago, but only after completing", async () => {
    const c = await mkContact();
    await mkPeriod(c, -400); // status 'active' with an old end: the gap this migration closes
    const before = (await q("select public.retention_plan() as p")).rows[0].p;
    expect(before.ended_patients.ids).not.toContain(c);
    await run();
    const after = (await q("select public.retention_plan() as p")).rows[0].p;
    expect(after.ended_patients.ids).toContain(c);
  });
});
