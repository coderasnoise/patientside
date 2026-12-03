import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping patient search tests.\n");
}

const STAFF_EMP = "00000000-0000-0000-0000-0000000000e1";
const STAFF_ADM = "00000000-0000-0000-0000-0000000000a1";
const PATIENT_USER = "00000000-0000-0000-0000-0000000000b1";

type Row = { id: string; full_name: string | null; advisor_name: string | null; total_count: string; active_until: Date | null };

describe.skipIf(!enabled)("search_contacts / staff_directory", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  const ids: Record<string, string> = {};
  const search = async (query: string | null, status: string | null = null, limit = 25, offset = 0) =>
    (
      await q("select * from public.search_contacts($1, $2::public.contact_status, $3, $4)", [
        query,
        status,
        limit,
        offset,
      ])
    ).rows as Row[];
  const names = (rows: Row[]) => rows.map((r) => r.full_name);

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id) values ($1),($2),($3)", [STAFF_EMP, STAFF_ADM, PATIENT_USER]);
    await q("insert into public.staff (user_id, full_name, role) values ($1,'Elif Danışman','employee'),($2,'Ali Yönetici','admin')", [
      STAFF_EMP,
      STAFF_ADM,
    ]);
    const pkg = (await q("insert into public.packages (name, duration_days) values ('P', 30) returning id")).rows[0].id;
    const mk = async (key: string, name: string, email: string, phone: string, status: string, userId: string | null = null) => {
      ids[key] = (
        await q(
          "insert into public.contacts (full_name,email,phone_e164,status,country,user_id) values ($1,$2,$3,$4,'TR',$5) returning id",
          [name, email, phone, status, userId],
        )
      ).rows[0].id;
    };
    await mk("ayse", "Ayşe Yılmaz", "ayse@example.com", "+905551234567", "patient", PATIENT_USER);
    await mk("john", "John Smith", "john.smith@mail.test", "+447700900123", "lead");
    await mk("pct", "100% Real", "pct@x.test", "+905550000001", "lead");
    await mk("under", "A_B Person", "ab@x.test", "+905550000002", "lead");
    await mk("quote", "O'Brien; DROP TABLE contacts;--", "ob@x.test", "+905550000003", "completed");
    // a period for ayse: advisor Elif, active
    const pay = (
      await q(
        "insert into public.payments (contact_id, package_id, currency, amount_minor, status) values ($1,$2,'GBP',100,'succeeded') returning id",
        [ids.ayse, pkg],
      )
    ).rows[0].id;
    await q(
      "insert into public.service_periods (contact_id, package_id, payment_id, starts_at, ends_at, status, advisor_staff_id) values ($1,$2,$3,'2099-01-01','2099-02-01','active',$4)",
      [ids.ayse, pkg, pay, STAFF_EMP],
    );
  });
  afterAll(async () => {
    await db?.close();
  });

  it("staff (employee) searches by name substring, case-insensitively", async () => {
    await db.as(STAFF_EMP, async () => {
      expect(names(await search("YıLM"))).toEqual(["Ayşe Yılmaz"]);
      expect(names(await search("  john "))).toEqual(["John Smith"]);
    });
  });

  it("searches by e-mail substring", async () => {
    await db.as(STAFF_ADM, async () => {
      expect(names(await search("smith@mail"))).toEqual(["John Smith"]);
    });
  });

  it("finds a patient by the LAST 3+ digits of the phone, also when typed with spaces", async () => {
    await db.as(STAFF_EMP, async () => {
      expect(names(await search("567"))).toEqual(["Ayşe Yılmaz"]);
      expect(names(await search("4567"))).toEqual(["Ayşe Yılmaz"]);
      expect(names(await search("+90 555 123 4567"))).toEqual(["Ayşe Yılmaz"]);
      expect(names(await search("0123"))).toEqual(["John Smith"]);
    });
  });

  it("does not use the phone branch for fewer than 3 digits", async () => {
    await db.as(STAFF_EMP, async () => {
      expect(await search("67")).toEqual([]);
    });
  });

  it("returns advisor name (via the staff directory, also for employees) and the end of access", async () => {
    await db.as(STAFF_EMP, async () => {
      const [r] = await search("ayse");
      expect(r.advisor_name).toBe("Elif Danışman");
      expect(r.active_until?.toISOString()).toBe("2099-02-01T00:00:00.000Z");
      const [j] = await search("john");
      expect(j.advisor_name).toBeNull();
      expect(j.active_until).toBeNull();
    });
  });

  it("filters by status", async () => {
    await db.as(STAFF_EMP, async () => {
      expect(names(await search(null, "completed"))).toEqual(["O'Brien; DROP TABLE contacts;--"]);
      expect((await search(null, "lead")).length).toBe(3);
    });
  });

  it("a patient (non-staff authenticated) gets zero rows, even their own contact", async () => {
    await db.as(PATIENT_USER, async () => {
      expect(await search(null)).toEqual([]);
      expect(await search("ayse")).toEqual([]);
      expect((await q("select * from public.staff_directory()")).rows).toEqual([]);
    });
  });

  it("anon cannot execute the functions", async () => {
    await db.as("anon", async () => {
      expect(await db.errorCode(() => search("a"))).toBe("42501");
      expect(await db.errorCode(() => q("select * from public.staff_directory()"))).toBe("42501");
    });
  });

  it("treats quotes, semicolons, % and _ as plain text", async () => {
    await db.as(STAFF_EMP, async () => {
      expect(names(await search("O'Brien; DROP"))).toEqual(["O'Brien; DROP TABLE contacts;--"]);
      expect(names(await search("contacts;--"))).toEqual(["O'Brien; DROP TABLE contacts;--"]);
      expect(names(await search("100%"))).toEqual(["100% Real"]);
      expect(names(await search("A_B"))).toEqual(["A_B Person"]);
      // wildcards do not act as wildcards
      expect(names(await search("%"))).toEqual(["100% Real"]);
      expect(names(await search("_"))).toEqual(["A_B Person"]);
      expect(await search("a_e")).toEqual([]);
      expect(await search("j%n")).toEqual([]);
    });
  });

  it("paginates with a correct total_count and caps the limit at 100", async () => {
    await db.as(STAFF_EMP, async () => {
      const p1 = await search(null, null, 2, 0);
      const p2 = await search(null, null, 2, 2);
      const p3 = await search(null, null, 2, 4);
      expect([p1.length, p2.length, p3.length]).toEqual([2, 2, 1]);
      for (const r of [...p1, ...p2, ...p3]) expect(Number(r.total_count)).toBe(5);
      expect(new Set([...p1, ...p2, ...p3].map((r) => r.id)).size).toBe(5);
      expect(await search(null, null, 2, 10)).toEqual([]);
      expect((await search(null, null, 100000, 0)).length).toBe(5);
      expect((await q("select pg_get_functiondef('public.search_contacts(text,public.contact_status,int,int)'::regprocedure) d")).rows[0].d).toContain("100");
    });
  });

  it("orders newest activity first: the contact with a future period comes first", async () => {
    await db.as(STAFF_EMP, async () => {
      expect((await search(null))[0].id).toBe(ids.ayse);
    });
  });
});
