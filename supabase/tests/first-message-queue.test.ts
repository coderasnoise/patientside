import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping first message queue tests.\n");
}

const STAFF_EMP = "00000000-0000-0000-0000-0000000000e1";
const STAFF_ADM = "00000000-0000-0000-0000-0000000000a1";
const PATIENT_USER = "00000000-0000-0000-0000-0000000000b1";

type Row = {
  service_period_id: string;
  contact_id: string;
  full_name: string | null;
  package_name: string;
  advisor_name: string | null;
  hours_elapsed: string;
};

describe.skipIf(!enabled)("first_message_queue", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  const queue = async () => (await q("select * from public.first_message_queue()")).rows as Row[];
  const periods: Record<string, string> = {};

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id) values ($1),($2),($3)", [STAFF_EMP, STAFF_ADM, PATIENT_USER]);
    await q(
      "insert into public.staff (user_id, full_name, role) values ($1,'Elif Danışman','employee'),($2,'Ali Yönetici','admin')",
      [STAFF_EMP, STAFF_ADM],
    );
    const pkg = (await q("insert into public.packages (name, duration_days) values ('Paket A', 30) returning id")).rows[0].id;
    // key, paid hours ago, payment status, first message set, period status, user, advisor
    const mk = async (
      key: string,
      hoursAgo: number,
      payStatus: string,
      firstMsg: boolean,
      periodStatus: string,
      userId: string | null = null,
      advisor: string | null = null,
    ) => {
      const c = (
        await q("insert into public.contacts (full_name, user_id, status) values ($1,$2,'patient') returning id", [key, userId])
      ).rows[0].id;
      const pay = (
        await q(
          `insert into public.payments (contact_id, package_id, currency, amount_minor, status, paid_at)
           values ($1,$2,'GBP',100,$3, now() - make_interval(hours => $4)) returning id`,
          [c, pkg, payStatus, hoursAgo],
        )
      ).rows[0].id;
      periods[key] = (
        await q(
          `insert into public.service_periods (contact_id, package_id, payment_id, starts_at, ends_at, status, advisor_staff_id, first_message_sent_at)
           values ($1,$2,$3, now() - interval '1 day', now() + interval '30 days', $4, $5, case when $6 then now() else null end)
           returning id`,
          [c, pkg, pay, periodStatus, advisor, firstMsg],
        )
      ).rows[0].id;
    };
    await mk("newer", 5, "succeeded", false, "active", PATIENT_USER, STAFF_EMP);
    await mk("oldest", 30, "succeeded", false, "active", null, null);
    await mk("middle", 21, "succeeded", false, "active", null, STAFF_ADM);
    await mk("done", 40, "succeeded", true, "active");
    await mk("pending", 50, "pending", false, "active");
    await mk("failed", 50, "failed", false, "active");
    await mk("completed", 60, "succeeded", false, "completed");
  });
  afterAll(async () => {
    await db?.close();
  });

  it("staff sees only active, succeeded, unmessaged periods, oldest payment first", async () => {
    for (const who of [STAFF_EMP, STAFF_ADM]) {
      await db.as(who, async () => {
        const rows = await queue();
        expect(rows.map((r) => r.full_name)).toEqual(["oldest", "middle", "newer"]);
        expect(rows[0].package_name).toBe("Paket A");
        expect(Number(rows[0].hours_elapsed)).toBeGreaterThanOrEqual(30);
        expect(Number(rows[0].hours_elapsed)).toBeLessThan(30.1);
        expect(rows[0].advisor_name).toBeNull();
        expect(rows[1].advisor_name).toBe("Ali Yönetici");
        expect(rows[2].advisor_name).toBe("Elif Danışman");
      });
    }
  });

  it("a period leaves the queue once first_message_sent_at is set", async () => {
    await db.as(STAFF_EMP, async () => {
      await q("update public.service_periods set first_message_sent_at = now() where id = $1", [periods.oldest]);
      expect((await queue()).map((r) => r.full_name)).toEqual(["middle", "newer"]);
    });
  });

  it("a patient (even with an own period in the queue) gets nothing", async () => {
    await db.as(PATIENT_USER, async () => {
      expect(await queue()).toEqual([]);
    });
  });

  it("anon cannot execute it", async () => {
    await db.as("anon", async () => {
      expect(await db.errorCode(() => q("select * from public.first_message_queue()"))).toBe("42501");
    });
  });

  it("an inactive staff member gets nothing", async () => {
    await q("update public.staff set active = false where user_id = $1", [STAFF_EMP]);
    await db.as(STAFF_EMP, async () => {
      expect(await queue()).toEqual([]);
    });
    await q("update public.staff set active = true where user_id = $1", [STAFF_EMP]);
  });

  it("marking the first message twice by staff keeps the first timestamp when guarded by IS NULL", async () => {
    await db.as(STAFF_ADM, async () => {
      const upd = () =>
        q("update public.service_periods set first_message_sent_at = now() where id = $1 and first_message_sent_at is null", [
          periods.newer,
        ]);
      expect((await upd()).rowCount).toBe(1);
      expect((await upd()).rowCount).toBe(0);
    });
  });
});
