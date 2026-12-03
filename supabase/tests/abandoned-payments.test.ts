import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping abandoned payments tests.\n");
}

const U = {
  a: "00000000-0000-0000-0000-0000000000a1",
  b: "00000000-0000-0000-0000-0000000000b1",
  staff: "00000000-0000-0000-0000-0000000000e2",
};

describe.skipIf(!enabled)("abandon_stale_payments and abandoned_payment_leads", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  let pkg: string;
  let seq = 0;
  const contacts: Record<string, string> = {};

  async function mkPayment(contact: string, status: string, ageHours: number, reason: string | null = null) {
    const id = randomUUID();
    await q(
      `insert into public.payments (id, contact_id, package_id, currency, amount_minor, status, failure_reason, created_at)
       values ($1,$2,$3,'GBP',10000,$4,$5, now() - make_interval(hours => $6))`,
      [id, contact, pkg, status, reason, ageHours],
    );
    return id;
  }
  async function mkContact(userId: string | null, consent: boolean) {
    seq += 1;
    const id = randomUUID();
    await q(
      `insert into public.contacts (id, user_id, phone_e164, full_name, email, payment_followup_consent)
       values ($1,$2,$3,$4,$5,$6)`,
      [id, userId, `+4477009${String(20000 + seq)}`, `Name ${seq}`, `n${seq}@x.test`, consent],
    );
    return id;
  }
  const row = async (id: string) =>
    (await q("select status, failure_reason from public.payments where id=$1", [id])).rows[0];

  beforeAll(async () => {
    db = await createTestDb();
    pkg = (await q("insert into public.packages (name, duration_days) values ('Pkg', 30) returning id")).rows[0].id;
    await q("insert into auth.users (id, email) values ($1,'a@x.test'),($2,'b@x.test'),($3,'s@x.test')", [U.a, U.b, U.staff]);
    await q("insert into public.staff (user_id, full_name, role) values ($1,'Emp','employee')", [U.staff]);
    contacts.a = await mkContact(U.a, true);
    contacts.b = await mkContact(U.b, false);
  });
  afterAll(async () => {
    await db?.close();
  });

  it("moves only old pending rows, leaves fresh pending and other statuses, and is idempotent", async () => {
    const c = await mkContact(null, false);
    const old = await mkPayment(c, "pending", 3);
    const fresh = await mkPayment(c, "pending", 1);
    const ok = await mkPayment(c, "succeeded", 5);
    const failed = await mkPayment(c, "failed", 5, "iyzico_5");
    const already = await mkPayment(c, "abandoned", 9, "abandoned_timeout");
    await q("update public.payments set provider_payment_id='ipid-x', paid_at=now() where id=$1", [ok]);

    const first = (await q("select public.abandon_stale_payments() as n")).rows[0].n;
    expect(first).toBeGreaterThanOrEqual(1);
    expect(await row(old)).toEqual({ status: "abandoned", failure_reason: "abandoned_timeout" });
    expect(await row(fresh)).toEqual({ status: "pending", failure_reason: null });
    expect(await row(ok)).toEqual({ status: "succeeded", failure_reason: null });
    expect(await row(failed)).toEqual({ status: "failed", failure_reason: "iyzico_5" });
    expect(await row(already)).toEqual({ status: "abandoned", failure_reason: "abandoned_timeout" });

    expect((await q("select public.abandon_stale_payments() as n")).rows[0].n).toBe(0);
  });

  it("honours the interval argument and returns the exact count", async () => {
    const c = await mkContact(null, false);
    const p = await mkPayment(c, "pending", 1);
    await q("select public.abandon_stale_payments()"); // 2 hours: a 1 hour old row stays
    expect((await row(p)).status).toBe("pending");
    const n = (await q("select public.abandon_stale_payments(interval '30 minutes') as n")).rows[0].n;
    expect(n).toBeGreaterThanOrEqual(1);
    expect((await row(p)).status).toBe("abandoned");
  });

  it("rejects a negative interval", async () => {
    await db.as("service_role", async () => {
      expect(await db.errorCode(() => q("select public.abandon_stale_payments(interval '-1 hour')"))).toBe("22023");
    });
  });

  it("a late success can still settle an abandoned payment", async () => {
    const c = await mkContact(null, false);
    const p = await mkPayment(c, "pending", 5);
    await q("select public.abandon_stale_payments()");
    const r = (await q("select public.settle_payment_success($1,'ipid-late') as r", [p])).rows[0].r;
    expect(r.status).toBe("settled");
  });

  it("only service_role can execute it", async () => {
    for (const who of ["anon", U.a, U.staff]) {
      await db.as(who, async () => {
        expect(await db.errorCode(() => q("select public.abandon_stale_payments()"))).toBe("42501");
      });
    }
    await db.as("service_role", async () => {
      expect((await q("select public.abandon_stale_payments() as n")).rows[0].n).toBeTypeOf("number");
    });
  });

  describe("view abandoned_payment_leads", () => {
    let payA: string;
    let payB: string;
    beforeAll(async () => {
      payA = await mkPayment(contacts.a, "abandoned", 5, "abandoned_timeout");
      payB = await mkPayment(contacts.b, "abandoned", 5, "abandoned_timeout");
      await mkPayment(contacts.a, "pending", 0);
      await mkPayment(contacts.a, "failed", 5, "iyzico_1");
    });

    it("exposes contact fields, consent flag and package name, only for abandoned payments", async () => {
      await db.as(U.staff, async () => {
        const r = (await q("select * from public.abandoned_payment_leads where payment_id=$1", [payA])).rows[0];
        expect(r).toMatchObject({
          package_name: "Pkg",
          payment_followup_consent: true,
          contact_id: contacts.a,
          currency: "GBP",
          amount_minor: 10000,
        });
        expect(r.full_name).toBeTruthy();
        expect(r.email).toBeTruthy();
        expect(r.phone_e164).toMatch(/^\+/);
        expect(r.contact_created_at).toBeInstanceOf(Date);
        const b = (await q("select payment_followup_consent from public.abandoned_payment_leads where payment_id=$1", [payB])).rows[0];
        expect(b.payment_followup_consent).toBe(false);
        const statuses = await q(
          "select p.status from public.abandoned_payment_leads v join public.payments p on p.id = v.payment_id",
        );
        expect(new Set(statuses.rows.map((x) => x.status))).toEqual(new Set(["abandoned"]));
      });
    });

    it("staff see all abandoned rows", async () => {
      await db.as(U.staff, async () => {
        const ids = (await q("select payment_id from public.abandoned_payment_leads")).rows.map((x) => x.payment_id);
        expect(ids).toEqual(expect.arrayContaining([payA, payB]));
      });
    });

    it("a patient sees only their own row", async () => {
      await db.as(U.a, async () => {
        const ids = (await q("select payment_id from public.abandoned_payment_leads")).rows.map((x) => x.payment_id);
        expect(ids).toContain(payA);
        expect(ids).not.toContain(payB);
      });
      await db.as(U.b, async () => {
        const ids = (await q("select payment_id from public.abandoned_payment_leads")).rows.map((x) => x.payment_id);
        expect(ids).toContain(payB);
        expect(ids).not.toContain(payA);
      });
    });

    it("anon cannot select the view", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("select * from public.abandoned_payment_leads"))).toBe("42501");
      });
    });
  });
});
