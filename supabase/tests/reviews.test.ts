import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping reviews tests.\n");
}

const U = {
  patient: "00000000-0000-0000-0000-00000000000a",
  other: "00000000-0000-0000-0000-00000000000b",
  employee: "00000000-0000-0000-0000-0000000000e1",
  admin: "00000000-0000-0000-0000-0000000000ad",
  inactiveAdmin: "00000000-0000-0000-0000-0000000000ae",
};
const C = {
  patient: "10000000-0000-0000-0000-00000000000a",
  other: "10000000-0000-0000-0000-00000000000b",
};
const PKG = "20000000-0000-0000-0000-000000000001";
const P = {
  ended: "30000000-0000-0000-0000-000000000001", // patient, ends_at in the past, still 'active' (cron not run yet)
  completed: "30000000-0000-0000-0000-000000000002", // patient, status 'completed'
  running: "30000000-0000-0000-0000-000000000003", // patient, still running
  otherEnded: "30000000-0000-0000-0000-000000000004", // other patient, ended
};
const INSUFFICIENT_PRIVILEGE = "42501";
const CHECK_VIOLATION = "23514";
const UNIQUE_VIOLATION = "23505";

describe.skipIf(!enabled)("reviews", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  const write = (period: string, rating = 5, body = "Very helpful, thank you.") => () =>
    q("insert into public.reviews (service_period_id, rating, body) values ($1, $2, $3)", [period, rating, body]);

  beforeAll(async () => {
    db = await createTestDb();
    await q(
      `insert into auth.users (id, email) values ($1,'p@x.test'),($2,'o@x.test'),($3,'e@x.test'),($4,'a@x.test'),($5,'i@x.test')`,
      [U.patient, U.other, U.employee, U.admin, U.inactiveAdmin],
    );
    await q(
      `insert into public.staff (user_id, full_name, role, active) values
        ($1,'Emp','employee',true),($2,'Adm','admin',true),($3,'Old','admin',false)`,
      [U.employee, U.admin, U.inactiveAdmin],
    );
    await q(
      `insert into public.contacts (id, user_id, full_name, phone_e164, status) values
        ($1,$2,'ayşe nur kaya','+905551112233','patient'),($3,$4,'John Smith','+447700900123','patient')`,
      [C.patient, U.patient, C.other, U.other],
    );
    await q(`insert into public.packages (id, name, duration_days) values ($1,'Basic',30)`, [PKG]);
    await q(
      `insert into public.service_periods (id, contact_id, package_id, starts_at, ends_at, status) values
        ($1,$5,$7, now() - interval '60 days', now() - interval '30 days', 'active'),
        ($2,$5,$7, now() - interval '200 days', now() - interval '170 days', 'completed'),
        ($3,$5,$7, now() - interval '1 day', now() + interval '29 days', 'active'),
        ($4,$6,$7, now() - interval '60 days', now() - interval '30 days', 'completed')`,
      [P.ended, P.completed, P.running, P.otherEnded, C.patient, C.other, PKG],
    );
  });

  afterAll(async () => {
    await db?.close();
  });

  it("has RLS enabled", async () => {
    const r = await q("select relrowsecurity from pg_class where oid = 'public.reviews'::regclass");
    expect(r.rows[0].relrowsecurity).toBe(true);
  });

  describe("review_display_name", () => {
    it.each([
      ["ayşe nur kaya", "Ayşe K."],
      ["Ayşe Kaya", "Ayşe K."],
      ["  John   smith ", "John S."],
      ["ışıl öztürk", "Işıl Ö."],
      ["isabel şahin", "Isabel Ş."],
      ["Ayşe", "Ayşe"],
      ["Ayşe.Kaya", "Ayşe K."],
      ["Kaya,Ayşe", "Kaya A."],
      ["Ayşe\u00a0Kaya", "Ayşe K."],
      ["ayşe_kaya1", "Ayşe K."],
      ["Mary-Jane O'Brien", "Mary-Jane O."],
      [" ,. ", null],
      ["", null],
      ["   ", null],
      [null, null],
    ])("%j -> %j", async (input, expected) => {
      const r = await q("select public.review_display_name($1) as n", [input]);
      expect(r.rows[0].n).toBe(expected);
    });

    it("never returns more than the first name and one initial", async () => {
      const r = await q("select public.review_display_name($1) as n", ["x".repeat(100) + " Long Surname"]);
      expect(r.rows[0].n).toBe("X" + "x".repeat(39) + " S.");
    });
  });

  describe("writing a review", () => {
    it("a patient can review an ended period; the server sets contact, short name and status", async () => {
      await db.as(U.patient, async () => {
        await q(
          `insert into public.reviews (service_period_id, rating, body) values ($1, 5, '  Very clear advice.  ')`,
          [P.ended],
        );
        const r = await q("select contact_id, display_name, status, body, reviewed_at from public.reviews");
        expect(r.rows).toEqual([
          { contact_id: C.patient, display_name: "Ayşe K.", status: "pending", body: "Very clear advice.", reviewed_at: null },
        ]);
      });
    });

    it("also when the period is marked completed", async () => {
      await db.as(U.patient, async () => {
        expect(await db.errorCode(write(P.completed))).toBeUndefined();
      });
    });

    it("not while the period is still running", async () => {
      await db.as(U.patient, async () => {
        expect(await db.errorCode(write(P.running))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("not for someone else's period", async () => {
      await db.as(U.patient, async () => {
        expect(await db.errorCode(write(P.otherEnded))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("only once per period", async () => {
      await db.as(U.patient, async () => {
        await write(P.ended)();
        expect(await db.errorCode(write(P.ended))).toBe(UNIQUE_VIOLATION);
      });
    });

    it("cannot choose its own status, name or contact", async () => {
      await db.as(U.patient, async () => {
        expect(
          await db.errorCode(() =>
            q("insert into public.reviews (service_period_id, rating, body, status) values ($1, 5, 'x', 'approved')", [
              P.ended,
            ]),
          ),
        ).toBe(INSUFFICIENT_PRIVILEGE);
        expect(
          await db.errorCode(() =>
            q("insert into public.reviews (service_period_id, rating, body, display_name) values ($1, 5, 'x', 'Fake')", [
              P.ended,
            ]),
          ),
        ).toBe(INSUFFICIENT_PRIVILEGE);
        expect(
          await db.errorCode(() =>
            q("insert into public.reviews (service_period_id, rating, body, contact_id) values ($1, 5, 'x', $2)", [
              P.ended,
              C.other,
            ]),
          ),
        ).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("rejects ratings outside 1-5 and blank or overlong text", async () => {
      await db.as(U.patient, async () => {
        expect(await db.errorCode(write(P.ended, 0))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(write(P.ended, 6))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(write(P.ended, 5, "   "))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(write(P.ended, 5, "x".repeat(601)))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(write(P.ended, 5, "x".repeat(600)))).toBeUndefined();
      });
    });

    it("anon cannot write", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(write(P.ended))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("a patient cannot edit or delete their review (0 rows)", async () => {
      await db.as(U.patient, async () => {
        await write(P.ended)();
        expect((await q("update public.reviews set status = 'approved'")).rowCount).toBe(0);
        expect((await q("delete from public.reviews")).rowCount).toBe(0);
        expect(await db.errorCode(() => q("update public.reviews set body = 'changed'"))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });
  });

  describe("reading and moderating", () => {
    beforeAll(async () => {
      await q("delete from public.reviews");
      await q(
        `insert into public.reviews (service_period_id, rating, body) values ($1, 5, 'Patient text'), ($2, 4, 'Other text')`,
        [P.ended, P.otherEnded],
      );
    });

    it("a patient sees only their own reviews", async () => {
      await db.as(U.patient, async () => {
        expect((await q("select body from public.reviews")).rows).toEqual([{ body: "Patient text" }]);
      });
    });

    it("employees and inactive admins see nothing; active admins see all", async () => {
      for (const who of [U.employee, U.inactiveAdmin]) {
        await db.as(who, async () => {
          expect((await q("select id from public.reviews")).rowCount, who).toBe(0);
        });
      }
      await db.as(U.admin, async () => {
        expect((await q("select id from public.reviews")).rowCount).toBe(2);
      });
    });

    it("anon cannot read the table", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("select id from public.reviews"))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("employees cannot approve", async () => {
      await db.as(U.employee, async () => {
        expect((await q("update public.reviews set status = 'approved'")).rowCount).toBe(0);
      });
    });

    it("an admin approves: reviewed_at/by are set, and only the status may change", async () => {
      await db.as(U.admin, async () => {
        const r = await q(
          "update public.reviews set status = 'approved' where body = 'Patient text' returning status, reviewed_by, reviewed_at",
        );
        expect(r.rows[0].status).toBe("approved");
        expect(r.rows[0].reviewed_by).toBe(U.admin);
        expect(r.rows[0].reviewed_at).not.toBeNull();
        expect(await db.errorCode(() => q("update public.reviews set body = 'edited'"))).toBe(INSUFFICIENT_PRIVILEGE);
        expect(await db.errorCode(() => q("update public.reviews set display_name = 'X'"))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("public_reviews returns approved reviews only, with the short name and no personal data", async () => {
      await q("update public.reviews set status = 'approved' where body = 'Patient text'");
      await q("update public.reviews set status = 'rejected' where body = 'Other text'");
      for (const who of ["anon", U.other] as const) {
        await db.as(who, async () => {
          const r = await q("select * from public.public_reviews()");
          expect(r.rows.map((x) => ({ ...x, id: undefined, approved_at: undefined }))).toEqual([
            { id: undefined, rating: 5, body: "Patient text", display_name: "Ayşe K.", approved_at: undefined },
          ]);
          expect(Object.keys(r.rows[0]).sort()).toEqual(["approved_at", "body", "display_name", "id", "rating"]);
        });
      }
    });

    it("public_reviews caps the limit", async () => {
      await db.as("anon", async () => {
        expect((await q("select * from public.public_reviews(0)")).rowCount).toBe(1);
        expect((await q("select * from public.public_reviews(1000)")).rowCount).toBe(1);
      });
    });

    it("anon cannot call the helper functions", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("select public.review_display_name('a b')"))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("anonymizing the contact deletes their reviews", async () => {
      await db.as("service_role", async () => {
        await q("select public.anonymize_contact($1)", [C.patient]);
        expect((await q("select count(*)::int as n from public.reviews where contact_id = $1", [C.patient])).rows[0].n).toBe(0);
        expect((await q("select count(*)::int as n from public.public_reviews()")).rows[0].n).toBe(0);
        expect((await q("select count(*)::int as n from public.reviews")).rows[0].n).toBe(1);
      });
    });
  });
});
