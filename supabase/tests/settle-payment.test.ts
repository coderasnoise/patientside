import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping settle_payment tests.\n");
}

describe.skipIf(!enabled)("settle_payment_success / fail_payment", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  let pkg: string;
  let seq = 0;

  // Committed fixtures (the concurrency test needs a second connection to see them).
  async function mk(opts: { status?: string; reason?: string | null; contactStatus?: string } = {}) {
    seq += 1;
    const contact = randomUUID();
    const pay = randomUUID();
    await q("insert into public.contacts (id, phone_e164, status) values ($1,$2,$3)", [
      contact,
      `+4477009${String(10000 + seq)}`,
      opts.contactStatus ?? "lead",
    ]);
    await q(
      `insert into public.payments (id, contact_id, package_id, currency, amount_minor, status, failure_reason)
       values ($1,$2,$3,'GBP',10000,$4,$5)`,
      [pay, contact, pkg, opts.status ?? "pending", opts.reason ?? null],
    );
    return { contact, pay };
  }
  const settle = async (pay: string, pid: string, paidAt?: string) =>
    (
      await q("select public.settle_payment_success($1,$2, coalesce($3::timestamptz, clock_timestamp())) as r", [
        pay,
        pid,
        paidAt ?? null,
      ])
    ).rows[0].r as Record<string, unknown>;
  const periods = async (pay: string) =>
    (await q("select * from public.service_periods where payment_id=$1", [pay])).rows;

  beforeAll(async () => {
    db = await createTestDb();
    pkg = (await q("insert into public.packages (name, duration_days) values ('P', 30) returning id")).rows[0].id;
  });
  afterAll(async () => {
    await db?.close();
  });

  it("settles once: payment succeeded, period active, ends_at = paid_at + duration_days, lead -> patient", async () => {
    const { pay, contact } = await mk();
    const r = await settle(pay, "ipid-1", "2026-03-01T10:00:00Z");
    expect(r.status).toBe("settled");
    const p = (await q("select * from public.payments where id=$1", [pay])).rows[0];
    expect(p).toMatchObject({ status: "succeeded", provider_payment_id: "ipid-1", failure_reason: null });
    expect(p.paid_at.toISOString()).toBe("2026-03-01T10:00:00.000Z");
    const rows = await periods(pay);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: r.service_period_id, contact_id: contact, package_id: pkg, status: "active" });
    expect(rows[0].starts_at.toISOString()).toBe("2026-03-01T10:00:00.000Z");
    expect(rows[0].ends_at.toISOString()).toBe("2026-03-31T10:00:00.000Z");
    expect((await q("select status from public.contacts where id=$1", [contact])).rows[0].status).toBe("patient");
  });

  it("a second call is already_settled with the same period id and creates no second period", async () => {
    const { pay } = await mk();
    const a = await settle(pay, "ipid-2");
    const b = await settle(pay, "ipid-2");
    expect(b).toEqual({ status: "already_settled", service_period_id: a.service_period_id });
    expect(await periods(pay)).toHaveLength(1);
  });

  it("leaves non-lead contacts alone", async () => {
    const { pay, contact } = await mk({ contactStatus: "completed" });
    await settle(pay, "ipid-3");
    expect((await q("select status from public.contacts where id=$1", [contact])).rows[0].status).toBe("completed");
  });

  it("settles a late success on a timed-out failed payment and clears failure_reason", async () => {
    const { pay } = await mk({ status: "failed", reason: "iyzico_5" });
    expect((await settle(pay, "ipid-4")).status).toBe("settled");
    expect((await q("select failure_reason from public.payments where id=$1", [pay])).rows[0].failure_reason).toBeNull();
  });

  it("never settles amount_mismatch / fraud_rejected / disputed payments", async () => {
    for (const [status, reason] of [["failed", "amount_mismatch"], ["failed", "fraud_rejected"], ["disputed", null]] as const) {
      const { pay, contact } = await mk({ status, reason });
      const r = await settle(pay, `ipid-x-${status}-${reason}`);
      expect(r.status).toBe("not_settleable");
      expect(await periods(pay)).toHaveLength(0);
      expect((await q("select status from public.payments where id=$1", [pay])).rows[0].status).toBe(status);
      expect((await q("select status from public.contacts where id=$1", [contact])).rows[0].status).toBe("lead");
    }
  });

  it("unknown payment returns not_found", async () => {
    expect((await settle(randomUUID(), "ipid-nf")).status).toBe("not_found");
  });

  it("returns conflict without changes when another payment owns the provider_payment_id", async () => {
    const a = await mk();
    const b = await mk();
    await settle(a.pay, "ipid-dup");
    const r = await settle(b.pay, "ipid-dup");
    expect(r).toEqual({ status: "conflict" });
    expect((await q("select status, provider_payment_id from public.payments where id=$1", [b.pay])).rows[0]).toEqual({
      status: "pending",
      provider_payment_id: null,
    });
    expect(await periods(b.pay)).toHaveLength(0);
  });

  it("concurrent settles from two connections yield exactly one period", async () => {
    const { pay } = await mk();
    const c1 = new Client({ connectionString: db.url });
    const c2 = new Client({ connectionString: db.url });
    await Promise.all([c1.connect(), c2.connect()]);
    try {
      const run = (c: Client) => c.query("select public.settle_payment_success($1,'ipid-conc') as r", [pay]);
      const [r1, r2] = await Promise.all([run(c1), run(c2)]);
      expect([r1.rows[0].r.status, r2.rows[0].r.status].sort()).toEqual(["already_settled", "settled"]);
      expect(r1.rows[0].r.service_period_id).toBe(r2.rows[0].r.service_period_id);
      expect(await periods(pay)).toHaveLength(1);
    } finally {
      await Promise.all([c1.end(), c2.end()]);
    }
  });

  it("concurrent settles of two payments with the same provider id: one wins, one conflicts", async () => {
    const a = await mk();
    const b = await mk();
    const c1 = new Client({ connectionString: db.url });
    const c2 = new Client({ connectionString: db.url });
    await Promise.all([c1.connect(), c2.connect()]);
    try {
      const run = (c: Client, p: string) => c.query("select public.settle_payment_success($1,'ipid-race') as r", [p]);
      const [r1, r2] = await Promise.all([run(c1, a.pay), run(c2, b.pay)]);
      expect([r1.rows[0].r.status, r2.rows[0].r.status].sort()).toEqual(["conflict", "settled"]);
      expect((await q("select count(*)::int n from public.payments where provider_payment_id='ipid-race'")).rows[0].n).toBe(1);
    } finally {
      await Promise.all([c1.end(), c2.end()]);
    }
  });

  describe("fail_payment", () => {
    const fail = async (pay: string, reason = "iyzico_5") =>
      (await q("select public.fail_payment($1,$2) as r", [pay, reason])).rows[0].r as Record<string, unknown>;

    it("moves pending to failed, idempotently", async () => {
      const { pay } = await mk();
      expect(await fail(pay)).toEqual({ status: "failed" });
      expect(await fail(pay, "other")).toEqual({ status: "unchanged", payment_status: "failed" });
      expect((await q("select failure_reason from public.payments where id=$1", [pay])).rows[0].failure_reason).toBe("iyzico_5");
    });
    it("never touches succeeded or other non-pending rows", async () => {
      const { pay } = await mk();
      await settle(pay, "ipid-f1");
      expect(await fail(pay)).toEqual({ status: "unchanged", payment_status: "succeeded" });
      const d = await mk({ status: "abandoned" });
      expect(await fail(d.pay)).toEqual({ status: "unchanged", payment_status: "abandoned" });
      expect((await fail(randomUUID())).status).toBe("not_found");
    });
  });

  describe("privileges", () => {
    it("anon and authenticated cannot execute either function; service_role can", async () => {
      const { pay } = await mk();
      const call = (fn: string) =>
        fn === "settle" ? q("select public.settle_payment_success($1,'ipid-priv')", [pay]) : q("select public.fail_payment($1,'x')", [pay]);
      for (const who of ["anon", "00000000-0000-0000-0000-0000000000f1"]) {
        for (const fn of ["settle", "fail"]) {
          await db.as(who, async () => {
            expect(await db.errorCode(() => call(fn))).toBe("42501");
          });
        }
      }
      await db.as("service_role", async () => {
        expect((await call("fail")).rows[0].fail_payment.status).toBe("failed");
      });
    });
  });
});
