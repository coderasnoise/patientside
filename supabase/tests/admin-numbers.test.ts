import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping admin numbers tests.\n");
}

const ADMIN = "00000000-0000-0000-0000-0000000000a1";
const EMP = "00000000-0000-0000-0000-0000000000e1";
const PATIENT = "00000000-0000-0000-0000-0000000000b1";

// March 2026 in Istanbul (UTC+3): [2026-02-28T21:00Z, 2026-03-31T21:00Z)
const FROM = "2026-02-28T21:00:00Z";
const TO = "2026-03-31T21:00:00Z";

type Numbers = {
  revenue_by_currency: Array<{ currency: string; count: number; amount_minor: number; estimated_try_minor: number | null; missing_rate_count: number }>;
  missing_rate_currencies: string[];
  revenue_try_minor: number | null;
  disputed_count: number;
  disputed_by_currency: Array<{ currency: string; count: number; amount_minor: number }>;
  lawyer_cost_try_minor: number;
  packages: Array<{ name: string; count: number; estimated_try_minor: number | null; missing_rate_count: number }>;
  new_patients: number;
  leads_created: number;
  first_message_waiting: number;
  first_message_overdue: number;
  abandoned_payments: number;
};

describe.skipIf(!enabled)("admin_month_numbers", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  const numbers = async (from = FROM, to = TO) =>
    (await q("select public.admin_month_numbers($1::timestamptz, $2::timestamptz) as n", [from, to])).rows[0].n as Numbers | null;

  let pkgA: string;
  let pkgB: string;
  const pay = async (
    contact: string,
    pkg: string,
    currency: string,
    amount: number,
    status: string,
    paidAt: string | null,
    disputed = false,
    createdAt = "2026-03-10T00:00:00Z",
  ) =>
    (
      await q(
        `insert into public.payments (contact_id, package_id, currency, amount_minor, status, paid_at, disputed, created_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [contact, pkg, currency, amount, status, paidAt, disputed, createdAt],
      )
    ).rows[0].id as string;
  const contact = async (name: string, createdAt: string, userId: string | null = null) =>
    (await q("insert into public.contacts (full_name, status, created_at, user_id) values ($1,'lead',$2,$3) returning id", [name, createdAt, userId]))
      .rows[0].id as string;
  const period = async (c: string, pkg: string, paymentId: string | null, startsAt: string, firstMessage: boolean) =>
    (
      await q(
        `insert into public.service_periods (contact_id, package_id, payment_id, starts_at, ends_at, first_message_sent_at)
         values ($1,$2,$3,$4::timestamptz,$4::timestamptz + interval '30 days', case when $5 then now() else null end) returning id`,
        [c, pkg, paymentId, startsAt, firstMessage],
      )
    ).rows[0].id as string;

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id) values ($1),($2),($3)", [ADMIN, EMP, PATIENT]);
    await q("insert into public.staff (user_id, full_name, role) values ($1,'A','admin'),($2,'E','employee')", [ADMIN, EMP]);
    pkgA = (await q("insert into public.packages (name, duration_days) values ('Paket A', 30) returning id")).rows[0].id;
    pkgB = (await q("insert into public.packages (name, duration_days) values ('Paket B', 60) returning id")).rows[0].id;

    // Rates: Friday 2026-03-06 GBP 40, EUR 35; Monday 2026-03-09 GBP 41. No EUR rate before the 6th.
    await q(
      `insert into public.fx_rates (rate_date, currency, try_per_unit) values
        ('2026-03-06','GBP',40),('2026-03-06','EUR',35),('2026-03-09','GBP',41)`,
    );

    const c1 = await contact("c1", "2026-03-02T10:00:00Z");
    const c2 = await contact("c2", "2026-03-03T10:00:00Z");
    const c3 = await contact("c3", "2026-03-04T10:00:00Z");
    const c4 = await contact("c4", "2026-02-10T10:00:00Z"); // lead before March
    const c5 = await contact("c5", "2026-02-11T10:00:00Z", PATIENT); // earlier patient who extends in March
    await contact("c6", "2026-04-02T10:00:00Z"); // lead after March

    // Revenue payments
    // GBP on Saturday 2026-03-07 -> falls back to Friday's 40 (weekend); amount 1000 -> 40000
    const p1 = await pay(c1, pkgA, "GBP", 1000, "succeeded", "2026-03-07T12:00:00Z");
    // GBP on Monday 2026-03-09 (Istanbul) -> 41; amount 2000 -> 82000
    const p2 = await pay(c2, pkgB, "GBP", 2000, "succeeded", "2026-03-09T09:00:00Z");
    // EUR Friday -> 35; amount 1000 -> 35000
    const p3 = await pay(c3, pkgA, "EUR", 1000, "succeeded", "2026-03-06T09:00:00Z");
    // TRY as is
    await pay(c3, pkgA, "TRY", 500000, "succeeded", "2026-03-15T09:00:00Z");
    // Istanbul day boundary: 2026-03-09T21:30Z is already 2026-03-10 in Istanbul, still rate of the 9th (41)
    await pay(c1, pkgA, "GBP", 100, "succeeded", "2026-03-09T21:30:00Z"); // 4100
    // Outside the month (Istanbul): 2026-03-31T21:00Z is April 1
    await pay(c1, pkgA, "GBP", 9999, "succeeded", "2026-03-31T21:00:00Z");
    await pay(c1, pkgA, "GBP", 9999, "succeeded", "2026-02-28T20:59:00Z");
    // Disputed: flag on a succeeded payment, and status 'disputed'
    await pay(c2, pkgA, "GBP", 3000, "succeeded", "2026-03-12T09:00:00Z", true);
    await pay(c2, pkgA, "EUR", 1500, "disputed", "2026-03-13T09:00:00Z");
    // Not revenue: pending / failed
    await pay(c4, pkgA, "GBP", 700, "pending", null, false, "2026-03-20T00:00:00Z");
    await pay(c4, pkgA, "GBP", 700, "failed", null, false, "2026-03-20T00:00:00Z");
    // Abandoned in March (2) and outside (1)
    await pay(c4, pkgA, "GBP", 700, "abandoned", null, false, "2026-03-21T00:00:00Z");
    await pay(c4, pkgA, "GBP", 700, "abandoned", null, false, "2026-03-31T20:00:00Z");
    await pay(c4, pkgA, "GBP", 700, "abandoned", null, false, "2026-04-01T00:00:00Z");

    // Service periods: c1..c3 first period in March; c5 has an earlier period and another in March.
    await period(c1, pkgA, p1, "2026-03-07T12:00:00Z", false);
    await period(c2, pkgB, p2, "2026-03-09T09:00:00Z", true);
    await period(c3, pkgA, p3, "2026-03-06T09:00:00Z", false);
    const earlier = await period(c5, pkgA, null, "2026-02-12T10:00:00Z", true);
    await period(c5, pkgA, null, "2026-03-20T10:00:00Z", true);

    // Lawyer cost: two in March, one outside
    await q(
      `insert into public.lawyer_assignments (service_period_id, lawyer_name, assigned_at, cost_minor) values
        ($1,'L1','2026-03-05T10:00:00Z',150000),($1,'L2','2026-03-25T10:00:00Z',25050),($1,'L3','2026-04-02T10:00:00Z',99999)`,
      [earlier],
    );
  });
  afterAll(async () => {
    await db?.close();
  });

  it("an admin gets every metric", async () => {
    await db.as(ADMIN, async () => {
      const n = (await numbers())!;
      const by = Object.fromEntries(n.revenue_by_currency.map((r) => [r.currency, r]));

      // GBP: 1000 (Sat, Friday's 40) + 2000 (Mon, 41) + 100 (late Mon night, still 41) = 3100 minor
      expect(by.GBP).toMatchObject({ count: 3, amount_minor: 3100, missing_rate_count: 0 });
      expect(by.GBP.estimated_try_minor).toBe(40000 + 82000 + 4100);
      expect(by.EUR).toMatchObject({ count: 1, amount_minor: 1000, estimated_try_minor: 35000 });
      expect(by.TRY).toMatchObject({ count: 1, amount_minor: 500000, estimated_try_minor: 500000 });
      expect(n.missing_rate_currencies).toEqual([]);
      expect(n.revenue_try_minor).toBe(126100 + 35000 + 500000);

      // Disputed: excluded from revenue, reported separately
      expect(n.disputed_count).toBe(2);
      expect(n.disputed_by_currency).toEqual([
        { currency: "GBP", count: 1, amount_minor: 3000 },
        { currency: "EUR", count: 1, amount_minor: 1500 },
      ]);

      expect(n.lawyer_cost_try_minor).toBe(175050);

      // Packages: A = p1 + p3 + TRY + 100 GBP = 4 ; B = p2 = 1
      expect(n.packages.map((p) => [p.name, p.count])).toEqual([
        ["Paket A", 4],
        ["Paket B", 1],
      ]);
      expect(n.packages[0].estimated_try_minor).toBe(40000 + 35000 + 500000 + 4100);
      expect(n.packages[1].estimated_try_minor).toBe(82000);

      expect(n.new_patients).toBe(3); // c1, c2, c3; c5 had an earlier period
      expect(n.leads_created).toBe(3); // c1, c2, c3 created in March
      expect(n.abandoned_payments).toBe(2);
      // c1 and c3 still wait for a first message (paid in March 2026; test clock is later => overdue)
      expect(n.first_message_waiting).toBe(2);
      expect(n.first_message_overdue).toBe(2);
    });
  });

  it("missing rate: GBP payment before the first rate", async () => {
    await q("insert into public.payments (contact_id, package_id, currency, amount_minor, status, paid_at) select id, $1, 'GBP', 800, 'succeeded', '2026-03-03T09:00:00Z' from public.contacts where full_name='c1'", [pkgA]);
    await q("insert into public.payments (contact_id, package_id, currency, amount_minor, status, paid_at) select id, $1, 'TRY', 1000, 'succeeded', '2026-03-03T09:00:00Z' from public.contacts where full_name='c1'", [pkgA]);
    await db.as(ADMIN, async () => {
      const n = (await numbers())!;
      const gbp = n.revenue_by_currency.find((r) => r.currency === "GBP")!;
      expect(gbp).toMatchObject({ count: 4, amount_minor: 3900, missing_rate_count: 1, estimated_try_minor: null });
      expect(n.missing_rate_currencies).toEqual(["GBP"]);
      expect(n.revenue_try_minor).toBeNull();
      // EUR and TRY stay computable per currency; originals are still shown
      expect(n.revenue_by_currency.find((r) => r.currency === "EUR")!.estimated_try_minor).toBe(35000);
      expect(n.revenue_by_currency.find((r) => r.currency === "TRY")!.estimated_try_minor).toBe(501000);
      expect(n.packages.find((p) => p.name === "Paket A")!.estimated_try_minor).toBeNull();
      expect(n.packages.find((p) => p.name === "Paket B")!.estimated_try_minor).toBe(82000);
    });
    await q("delete from public.payments where amount_minor in (800) or (currency='TRY' and amount_minor=1000)");
  });

  it("an empty range returns zeros and a zero total (not null)", async () => {
    await db.as(ADMIN, async () => {
      const n = (await numbers("2030-01-01T00:00:00Z", "2030-02-01T00:00:00Z"))!;
      expect(n.revenue_try_minor).toBe(0);
      expect(n.revenue_by_currency).toEqual([]);
      expect(n.packages).toEqual([]);
      expect(n.new_patients).toBe(0);
      expect(n.leads_created).toBe(0);
    });
  });

  it("rejects an invalid range", async () => {
    await db.as(ADMIN, async () => {
      expect(await db.errorCode(() => numbers(TO, FROM))).toBe("22023");
    });
  });

  it("employees and patients get nothing", async () => {
    for (const who of [EMP, PATIENT]) {
      await db.as(who, async () => {
        expect(await numbers()).toBeNull();
      });
    }
  });

  it("an inactive admin gets nothing", async () => {
    // A second admin keeps the last-admin guard quiet while the first one is deactivated.
    await q("insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000a2')");
    await q("insert into public.staff (user_id, full_name, role) values ('00000000-0000-0000-0000-0000000000a2','Z','admin')");
    await q("update public.staff set active = false where user_id = $1", [ADMIN]);
    await db.as(ADMIN, async () => {
      expect(await numbers()).toBeNull();
    });
    await q("update public.staff set active = true where user_id = $1", [ADMIN]);
  });

  it("anon cannot execute it", async () => {
    await db.as("anon", async () => {
      expect(await db.errorCode(() => numbers())).toBe("42501");
    });
  });
});
