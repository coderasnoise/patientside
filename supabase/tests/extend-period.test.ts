import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping extend-period tests.\n");
}

const STAFF = "00000000-0000-0000-0000-0000000000e1";
const STAFF_ADM = "00000000-0000-0000-0000-0000000000a1";
const DAY = 86_400_000;

describe.skipIf(!enabled)("settle_payment_success: contiguous extension (task 3.11)", () => {
  let db: TestDb;
  let pkg: string;
  let seq = 0;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);

  const newContact = async () => {
    seq += 1;
    return (
      await q("insert into public.contacts (phone_e164, status) values ($1,'lead') returning id", [
        `+4477009${String(10000 + seq)}`,
      ])
    ).rows[0].id as string;
  };
  const mkPay = async (contact: string) =>
    (
      await q(
        `insert into public.payments (contact_id, package_id, currency, amount_minor, status)
         values ($1,$2,'GBP',10000,'pending') returning id`,
        [contact, pkg],
      )
    ).rows[0].id as string;
  const settle = async (pay: string, paidAt: Date) =>
    (await q("select public.settle_payment_success($1,$2,$3) as r", [pay, `pid-${randomUUID()}`, paidAt])).rows[0]
      .r as { status: string };
  const period = async (pay: string) =>
    (await q("select * from public.service_periods where payment_id=$1", [pay])).rows[0] as {
      starts_at: Date;
      ends_at: Date;
      first_message_sent_at: Date | null;
      advisor_staff_id: string | null;
    };
  const queueIds = async () =>
    (await q("select service_period_id from public.first_message_queue()", [])).rows.map((r) => r.service_period_id);

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id) values ($1),($2)", [STAFF, STAFF_ADM]);
    await q("insert into public.staff (user_id, full_name, role) values ($1,'Elif','employee'),($2,'Ali','admin')", [
      STAFF,
      STAFF_ADM,
    ]);
    pkg = (await q("insert into public.packages (name, duration_days) values ('P', 30) returning id")).rows[0].id;
  });
  afterAll(async () => {
    await db?.close();
  });

  it("an extra package bought while the current one is active starts at the old end", async () => {
    const c = await newContact();
    const t0 = new Date(Date.now() - 5 * DAY);
    const p1 = await mkPay(c);
    await settle(p1, t0);
    const first = await period(p1);
    const p2 = await mkPay(c);
    const t1 = new Date(Date.now() - 1 * DAY);
    await settle(p2, t1);
    const second = await period(p2);
    expect(second.starts_at.getTime()).toBe(first.ends_at.getTime());
    expect(second.ends_at.getTime()).toBe(first.ends_at.getTime() + 30 * DAY);
  });

  it("after the old period ended (status active but past, or completed) it starts at paid_at", async () => {
    const c = await newContact();
    const p1 = await mkPay(c);
    await settle(p1, new Date(Date.now() - 60 * DAY)); // ended 30 days ago, status still active
    const paid = new Date(Date.now() - 1 * DAY);
    const p2 = await mkPay(c);
    await settle(p2, paid);
    expect((await period(p2)).starts_at.getTime()).toBe(paid.getTime());
    expect((await period(p2)).ends_at.getTime()).toBe(paid.getTime() + 30 * DAY);

    await q("update public.service_periods set status='completed' where contact_id=$1", [c]);
    const p3 = await mkPay(c);
    const paid3 = new Date(Date.now() - 2 * 3600_000);
    await settle(p3, paid3);
    expect((await period(p3)).starts_at.getTime()).toBe(paid3.getTime());
  });

  it("a first package starts at paid_at", async () => {
    const c = await newContact();
    const p = await mkPay(c);
    const paid = new Date(Date.now() - 3600_000);
    await settle(p, paid);
    expect((await period(p)).starts_at.getTime()).toBe(paid.getTime());
  });

  it("duplicate settlement is idempotent: still one period, dates unchanged", async () => {
    const c = await newContact();
    const p1 = await mkPay(c);
    await settle(p1, new Date(Date.now() - 5 * DAY));
    const p2 = await mkPay(c);
    expect((await settle(p2, new Date())).status).toBe("settled");
    const before = await period(p2);
    expect((await settle(p2, new Date(Date.now() + DAY))).status).toBe("already_settled");
    const after = await period(p2);
    expect(after.starts_at.getTime()).toBe(before.starts_at.getTime());
    expect((await q("select count(*)::int n from public.service_periods where payment_id=$1", [p2])).rows[0].n).toBe(1);
  });

  it("a first-time patient is in first_message_queue (timer from paid_at); a repeat patient is not", async () => {
    const c = await newContact();
    const p1 = await mkPay(c);
    await settle(p1, new Date(Date.now() - 5 * DAY));
    const id1 = (await q("select id from public.service_periods where payment_id=$1", [p1])).rows[0].id;
    await db.as(STAFF_ADM, async () => {
      expect(await queueIds()).toContain(id1);
      const row = (await q("select paid_at from public.first_message_queue() where service_period_id=$1", [id1])).rows[0];
      expect(row.paid_at.getTime()).toBeLessThan(Date.now() - 4 * DAY);
    });
    await q("update public.service_periods set first_message_sent_at=now() where id=$1", [id1]);
    const p2 = await mkPay(c);
    await settle(p2, new Date());
    const id2 = (await q("select id from public.service_periods where payment_id=$1", [p2])).rows[0].id;
    await db.as(STAFF_ADM, async () => {
      const ids = await queueIds();
      expect(ids).not.toContain(id1);
      expect(ids).not.toContain(id2);
    });
  });

  it("an extension period of a first-time patient (no message yet) is queued from its payment paid_at, not starts_at", async () => {
    const c = await newContact();
    const p1 = await mkPay(c);
    await settle(p1, new Date(Date.now() - 2 * DAY));
    const p2 = await mkPay(c);
    const paid = new Date(Date.now() - 3600_000);
    await settle(p2, paid);
    const id2 = (await q("select id from public.service_periods where payment_id=$1", [p2])).rows[0].id;
    await db.as(STAFF_ADM, async () => {
      const row = (await q("select paid_at from public.first_message_queue() where service_period_id=$1", [id2])).rows[0];
      expect(row.paid_at.getTime()).toBe(paid.getTime());
    });
  });

  it("a repeat patient inherits first_message_sent_at", async () => {
    const c = await newContact();
    const p1 = await mkPay(c);
    await settle(p1, new Date(Date.now() - 5 * DAY));
    const sent = new Date(Date.now() - 4 * DAY);
    await q("update public.service_periods set first_message_sent_at=$2 where payment_id=$1", [p1, sent]);
    const p2 = await mkPay(c);
    await settle(p2, new Date());
    expect((await period(p2)).first_message_sent_at?.getTime()).toBe(sent.getTime());
  });

  it("reuses the earliest non-null first message when several exist", async () => {
    const c = await newContact();
    const p1 = await mkPay(c);
    await settle(p1, new Date(Date.now() - 9 * DAY));
    const p2 = await mkPay(c);
    await settle(p2, new Date(Date.now() - 8 * DAY));
    const early = new Date(Date.now() - 7 * DAY);
    const late = new Date(Date.now() - 2 * DAY);
    await q("update public.service_periods set first_message_sent_at=$2 where payment_id=$1", [p1, late]);
    await q("update public.service_periods set first_message_sent_at=$2 where payment_id=$1", [p2, early]);
    const p3 = await mkPay(c);
    await settle(p3, new Date());
    expect((await period(p3)).first_message_sent_at?.getTime()).toBe(early.getTime());
  });

  it("repeat patient with no earlier first message still starts unsent", async () => {
    const c = await newContact();
    const p1 = await mkPay(c);
    await settle(p1, new Date(Date.now() - 2 * DAY));
    const p2 = await mkPay(c);
    await settle(p2, new Date());
    expect((await period(p2)).first_message_sent_at).toBeNull();
  });

  it("advisor reuse still works across an extension", async () => {
    const c = await newContact();
    const p1 = await mkPay(c);
    await settle(p1, new Date(Date.now() - 2 * DAY));
    const adv = (await period(p1)).advisor_staff_id;
    expect(adv).not.toBeNull();
    const p2 = await mkPay(c);
    await settle(p2, new Date());
    expect((await period(p2)).advisor_staff_id).toBe(adv);
  });
});
