import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping database/RLS tests.\n");
}

const U = {
  patientA: "00000000-0000-0000-0000-00000000000a",
  patientB: "00000000-0000-0000-0000-00000000000b",
  employee: "00000000-0000-0000-0000-0000000000e1",
  admin: "00000000-0000-0000-0000-0000000000ad",
};
const C = {
  a: "10000000-0000-0000-0000-00000000000a",
  b: "10000000-0000-0000-0000-00000000000b",
};
const PKG_ACTIVE = "20000000-0000-0000-0000-000000000001";
const PKG_INACTIVE = "20000000-0000-0000-0000-000000000002";
const PAY_A = "30000000-0000-0000-0000-00000000000a";
const PAY_B = "30000000-0000-0000-0000-00000000000b";
const PER_A = "40000000-0000-0000-0000-00000000000a";
const PER_B = "40000000-0000-0000-0000-00000000000b";

describe.skipIf(!enabled)("schema v1 RLS", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);

  beforeAll(async () => {
    db = await createTestDb();
    await q(
      `insert into auth.users (id, email) values
        ($1,'a@x.test'),($2,'b@x.test'),($3,'e@x.test'),($4,'ad@x.test')`,
      [U.patientA, U.patientB, U.employee, U.admin],
    );
    await q(
      `insert into public.staff (user_id, full_name, role) values
        ($1,'Emp','employee'),($2,'Adm','admin')`,
      [U.employee, U.admin],
    );
    await q(
      `insert into public.contacts (id, user_id, phone_e164, full_name, status) values
        ($1,$2,'+905551110001','Patient A','patient'),
        ($3,$4,'+905551110002','Patient B','patient'),
        (gen_random_uuid(),null,'+447700900001','Lead','lead')`,
      [C.a, U.patientA, C.b, U.patientB],
    );
    await q(
      `insert into public.packages (id, name, duration_days, active) values
        ($1,'Active',30,true),($2,'Inactive',30,false)`,
      [PKG_ACTIVE, PKG_INACTIVE],
    );
    await q(
      `insert into public.package_prices values ($1,'GBP',10000),($2,'GBP',20000)`,
      [PKG_ACTIVE, PKG_INACTIVE],
    );
    await q(
      `insert into public.payments (id, contact_id, package_id, currency, amount_minor, provider_payment_id, status) values
        ($1,$2,$3,'GBP',10000,'p-a','succeeded'),
        ($4,$5,$3,'GBP',10000,'p-b','succeeded')`,
      [PAY_A, C.a, PKG_ACTIVE, PAY_B, C.b],
    );
    await q(
      `insert into public.service_periods (id, contact_id, package_id, payment_id, starts_at, ends_at) values
        ($1,$2,$3,$4,now(),now()+interval '30 days'),
        ($5,$6,$3,$7,now(),now()+interval '30 days')`,
      [PER_A, C.a, PKG_ACTIVE, PAY_A, PER_B, C.b, PAY_B],
    );
    await q(
      `insert into public.lawyer_assignments (service_period_id, lawyer_name, cost_minor) values ($1,'Law',5000)`,
      [PER_A],
    );
  });

  afterAll(async () => {
    await db?.close();
  });

  describe("contacts", () => {
    it("patient reads own contact only", async () => {
      await db.as(U.patientA, async () => {
        const r = await q("select id from public.contacts");
        expect(r.rows.map((x) => x.id)).toEqual([C.a]);
        const other = await q("select id from public.contacts where id=$1", [C.b]);
        expect(other.rowCount).toBe(0);
      });
    });

    it("patient can update full_name, country and email of own row", async () => {
      await db.as(U.patientA, async () => {
        const r = await q(
          "update public.contacts set full_name='New', country='TR', email='n@x.test' where id=$1",
          [C.a],
        );
        expect(r.rowCount).toBe(1);
      });
    });

    it.each([
      ["phone_e164", "phone_e164='+905559999999'"],
      ["status", "status='completed'"],
      ["user_id", `user_id='${U.patientB}'`],
      ["payment_followup_consent", "payment_followup_consent=true"],
      ["service_messages_consent", "service_messages_consent=true"],
      ["consent_recorded_at", "consent_recorded_at=now()"],
      ["phone_verified_at", "phone_verified_at=now()"],
    ])("patient cannot update %s", async (_c, set) => {
      await db.as(U.patientA, async () => {
        const code = await db.errorCode(() => q(`update public.contacts set ${set} where id=$1`, [C.a]));
        expect(code).toBe("42501");
      });
    });

    it("patient cannot update another patient's contact", async () => {
      await db.as(U.patientA, async () => {
        const r = await q("update public.contacts set full_name='x' where id=$1", [C.b]);
        expect(r.rowCount).toBe(0);
      });
    });

    it("patient cannot insert or delete contacts", async () => {
      await db.as(U.patientA, async () => {
        expect(await db.errorCode(() => q("insert into public.contacts (phone_e164) values ('+905550000000')"))).toBe("42501");
        const r = await q("delete from public.contacts where id=$1", [C.a]);
        expect(r.rowCount).toBe(0);
      });
    });

    it("anon cannot read contacts", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("select * from public.contacts"))).toBe("42501");
      });
    });

    it("rejects invalid phone format", async () => {
      await db.as("postgres", async () => {
        expect(
          await db.errorCode(() => q("insert into public.contacts (phone_e164) values ('0555 123')")),
        ).toBe("23514");
      });
    });

    it("employee can read, insert and update contacts but not delete", async () => {
      await db.as(U.employee, async () => {
        expect((await q("select id from public.contacts")).rowCount).toBe(3);
        await q("insert into public.contacts (phone_e164) values ('+905550000001')");
        const u = await q("update public.contacts set status='completed' where id=$1", [C.a]);
        expect(u.rowCount).toBe(1);
        const d = await q("delete from public.contacts where id=$1", [C.a]);
        expect(d.rowCount).toBe(0);
      });
    });

    it("admin can delete contacts", async () => {
      await db.as(U.admin, async () => {
        const lead = await q("select id from public.contacts where status='lead'");
        const d = await q("delete from public.contacts where id=$1", [lead.rows[0].id]);
        expect(d.rowCount).toBe(1);
      });
    });

    it("updated_at changes on update", async () => {
      await db.as(U.employee, async () => {
        const before = await q("select updated_at from public.contacts where id=$1", [C.a]);
        await q("select pg_sleep(0.01)");
        await q("update public.contacts set country='UK' where id=$1", [C.a]);
        const after = await q("select updated_at from public.contacts where id=$1", [C.a]);
        expect(after.rows[0].updated_at.getTime()).toBeGreaterThan(before.rows[0].updated_at.getTime());
      });
    });
  });

  describe("payments and service_periods", () => {
    it("patient reads own payments and periods but not others'", async () => {
      await db.as(U.patientA, async () => {
        expect((await q("select id from public.payments")).rows.map((r) => r.id)).toEqual([PAY_A]);
        expect((await q("select id from public.service_periods")).rows.map((r) => r.id)).toEqual([PER_A]);
      });
    });

    it("patient cannot modify or insert payments and periods", async () => {
      await db.as(U.patientA, async () => {
        expect((await q("update public.payments set disputed=true")).rowCount).toBe(0); // RLS: no patient update policy
        expect(await db.errorCode(() => q("delete from public.payments"))).toBe("42501");
        expect(await db.errorCode(() => q("update public.service_periods set status='completed'"))).toBe("42501");
      });
    });

    it("anon cannot read payments or periods", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("select * from public.payments"))).toBe("42501");
        expect(await db.errorCode(() => q("select * from public.service_periods"))).toBe("42501");
      });
    });

    it("employee reads all payments and periods", async () => {
      await db.as(U.employee, async () => {
        expect((await q("select 1 from public.payments")).rowCount).toBe(2);
        expect((await q("select 1 from public.service_periods")).rowCount).toBe(2);
      });
    });

    it("employee can set disputed but not amount_minor", async () => {
      await db.as(U.employee, async () => {
        const r = await q("update public.payments set disputed=true where id=$1", [PAY_A]);
        expect(r.rowCount).toBe(1);
        expect(await db.errorCode(() => q("update public.payments set amount_minor=1 where id=$1", [PAY_A]))).toBe("42501");
      });
    });

    it("employee can update assignment columns of a period but not insert/delete", async () => {
      await db.as(U.employee, async () => {
        const r = await q("update public.service_periods set advisor_staff_id=$1, first_message_sent_at=now() where id=$2", [U.employee, PER_A]);
        expect(r.rowCount).toBe(1);
        expect(await db.errorCode(() => q("update public.service_periods set ends_at=now() where id=$1", [PER_A]))).toBe("42501");
        expect((await q("delete from public.service_periods")).rowCount).toBe(0);
      });
    });

    it("admin can delete a service period without dependants", async () => {
      await db.as(U.admin, async () => {
        const r = await q("delete from public.service_periods where id=$1", [PER_B]);
        expect(r.rowCount).toBe(1);
      });
    });

    it("duplicate provider_payment_id is rejected", async () => {
      await db.as("service_role", async () => {
        expect(
          await db.errorCode(() =>
            q(
              `insert into public.payments (contact_id, package_id, currency, amount_minor, provider_payment_id)
               values ($1,$2,'GBP',100,'p-a')`,
              [C.a, PKG_ACTIVE],
            ),
          ),
        ).toBe("23505");
      });
    });

    it("service_role can insert payments and periods (bypass)", async () => {
      await db.as("service_role", async () => {
        const r = await q(
          `insert into public.payments (contact_id, package_id, currency, amount_minor, provider_payment_id)
           values ($1,$2,'EUR',100,'p-new')`,
          [C.a, PKG_ACTIVE],
        );
        expect(r.rowCount).toBe(1);
      });
    });

    it("service_role can insert a pending payment with a unique provider_token", async () => {
      await db.as("service_role", async () => {
        const ins = `insert into public.payments (contact_id, package_id, currency, amount_minor, status, provider_token, provider_conversation_id)
           values ($1,$2,'TRY',100,'pending','tok-1','conv-1')`;
        expect((await q(ins, [C.a, PKG_ACTIVE])).rowCount).toBe(1);
        expect(await db.errorCode(() => q(ins, [C.a, PKG_ACTIVE]))).toBe("23505");
        const u = await q("update public.payments set status='failed', failure_reason='x' where provider_token='tok-1' and status='pending'");
        expect(u.rowCount).toBe(1);
        const again = await q("update public.payments set status='succeeded' where provider_token='tok-1' and status='pending'");
        expect(again.rowCount).toBe(0);
      });
    });

    it("anon and authenticated cannot write provider_token or failure_reason", async () => {
      for (const u of ["anon", U.patientA, U.employee]) {
        await db.as(u, async () => {
          expect(await db.errorCode(() => q("insert into public.payments (contact_id, package_id, currency, amount_minor, provider_token) values ($1,$2,'GBP',1,'t')", [C.a, PKG_ACTIVE]))).toBe("42501");
          expect(await db.errorCode(() => q("update public.payments set provider_token='x'"))).toBe("42501");
          expect(await db.errorCode(() => q("update public.payments set failure_reason='x'"))).toBe("42501");
        });
      }
    });

    it("employee and patient cannot insert payments", async () => {
      const sql = `insert into public.payments (contact_id, package_id, currency, amount_minor) values ($1,$2,'GBP',1)`;
      for (const u of [U.employee, U.patientA]) {
        await db.as(u, async () => {
          expect(await db.errorCode(() => q(sql, [C.a, PKG_ACTIVE]))).toBe("42501");
        });
      }
    });
  });

  describe("lawyer_assignments", () => {
    it("patient and anon cannot read lawyer assignments, even for own period", async () => {
      await db.as(U.patientA, async () => {
        expect((await q("select * from public.lawyer_assignments")).rowCount).toBe(0);
        expect(await db.errorCode(() => q("insert into public.lawyer_assignments (service_period_id, lawyer_name) values ($1,'x')", [PER_A]))).toBe("42501");
      });
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("select * from public.lawyer_assignments"))).toBe("42501");
      });
    });

    it("employee can select/insert/update but not delete; admin can delete", async () => {
      await db.as(U.employee, async () => {
        expect((await q("select 1 from public.lawyer_assignments")).rowCount).toBe(1);
        await q("insert into public.lawyer_assignments (service_period_id, lawyer_name) values ($1,'L2')", [PER_B]);
        expect((await q("update public.lawyer_assignments set cost_minor=1")).rowCount).toBe(2);
        expect((await q("delete from public.lawyer_assignments")).rowCount).toBe(0);
      });
      await db.as(U.admin, async () => {
        expect((await q("delete from public.lawyer_assignments")).rowCount).toBe(1);
      });
    });
  });

  describe("packages", () => {
    it("anon reads active packages and prices only", async () => {
      await db.as("anon", async () => {
        expect((await q("select id from public.packages")).rows.map((r) => r.id)).toEqual([PKG_ACTIVE]);
        expect((await q("select package_id from public.package_prices")).rows.map((r) => r.package_id)).toEqual([PKG_ACTIVE]);
      });
    });

    it("patient also sees only active packages", async () => {
      await db.as(U.patientA, async () => {
        expect((await q("select 1 from public.packages")).rowCount).toBe(1);
      });
    });

    it("anon cannot write packages", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("insert into public.packages (name,duration_days) values ('x',1)"))).toBe("42501");
      });
    });

    it("employee sees all packages but cannot insert/update/delete", async () => {
      await db.as(U.employee, async () => {
        expect((await q("select 1 from public.packages")).rowCount).toBe(2);
        expect(await db.errorCode(() => q("insert into public.packages (name,duration_days) values ('x',1)"))).toBe("42501");
        expect((await q("update public.packages set name='z'")).rowCount).toBe(0);
        expect((await q("delete from public.packages")).rowCount).toBe(0);
        expect(await db.errorCode(() => q("insert into public.package_prices values ($1,'EUR',5)", [PKG_ACTIVE]))).toBe("42501");
      });
    });

    it("admin can manage packages and prices", async () => {
      await db.as(U.admin, async () => {
        await q("insert into public.packages (name,duration_days) values ('New',10)");
        expect((await q("update public.packages set name='Renamed' where id=$1", [PKG_ACTIVE])).rowCount).toBe(1);
        await q("insert into public.package_prices values ($1,'EUR',5)", [PKG_ACTIVE]);
        expect((await q("delete from public.package_prices where currency='EUR'")).rowCount).toBe(1);
        expect((await q("delete from public.packages where id=$1", [PKG_INACTIVE])).rowCount).toBe(1);
      });
    });
  });

  describe("staff", () => {
    it("employee reads only own staff row", async () => {
      await db.as(U.employee, async () => {
        expect((await q("select user_id from public.staff")).rows.map((r) => r.user_id)).toEqual([U.employee]);
      });
    });

    it("employee cannot promote self or change anyone's role", async () => {
      await db.as(U.employee, async () => {
        expect((await q("update public.staff set role='admin' where user_id=$1", [U.employee])).rowCount).toBe(0);
        expect((await q("update public.staff set role='employee' where user_id=$1", [U.admin])).rowCount).toBe(0);
      });
      const r = await q("select role from public.staff where user_id=$1", [U.employee]);
      expect(r.rows[0].role).toBe("employee");
    });

    it("employee cannot insert staff rows", async () => {
      await db.as(U.employee, async () => {
        expect(
          await db.errorCode(() => q("insert into public.staff (user_id, role) values ($1,'admin')", [U.patientA])),
        ).toBe("42501");
      });
    });

    it("patient and anon cannot read staff", async () => {
      await db.as(U.patientA, async () => {
        expect((await q("select 1 from public.staff")).rowCount).toBe(0);
      });
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("select 1 from public.staff"))).toBe("42501");
      });
    });

    it("admin can read, insert and update staff", async () => {
      await db.as(U.admin, async () => {
        expect((await q("select 1 from public.staff")).rowCount).toBe(2);
        await q("insert into public.staff (user_id, role) values ($1,'employee')", [U.patientA]);
        expect((await q("update public.staff set role='admin' where user_id=$1", [U.employee])).rowCount).toBe(1);
      });
    });

    it("inactive staff lose access", async () => {
      await q("update public.staff set active=false where user_id=$1", [U.employee]);
      try {
        await db.as(U.employee, async () => {
          expect((await q("select 1 from public.contacts")).rowCount).toBe(0);
        });
      } finally {
        await q("update public.staff set active=true where user_id=$1", [U.employee]);
      }
    });
  });

  it("RLS is enabled on every public table", async () => {
    const r = await q(
      `select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='public' and c.relkind='r' and not c.relrowsecurity`,
    );
    expect(r.rows).toEqual([]);
  });
});
