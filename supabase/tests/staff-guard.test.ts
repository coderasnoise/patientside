import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping staff guard tests.\n");
}

const U = {
  admin1: "00000000-0000-0000-0000-0000000000a1",
  admin2: "00000000-0000-0000-0000-0000000000a2",
  employee: "00000000-0000-0000-0000-0000000000e1",
};
const CHECK_VIOLATION = "23514";

describe.skipIf(!enabled)("staff guard trigger", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);

  async function reset(admins: string[]) {
    await q("alter table public.staff disable trigger staff_guard");
    await q("delete from public.staff");
    await q("alter table public.staff enable trigger staff_guard");
    await q("insert into public.staff (user_id, full_name, role) values ($1,'Emp','employee')", [U.employee]);
    for (const a of admins) {
      await q("insert into public.staff (user_id, full_name, role) values ($1,'Adm','admin')", [a]);
    }
  }

  /** Run as service_role, optionally pretending the JWT subject is `sub`. */
  async function asServiceRole<T>(sub: string | null, fn: () => Promise<T>): Promise<T> {
    await q("begin");
    try {
      await q("set local role service_role");
      if (sub) await q("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
      return await fn();
    } finally {
      await q("rollback");
    }
  }

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id, email) values ($1,'a1@x.test'),($2,'a2@x.test'),($3,'e@x.test')", [
      U.admin1,
      U.admin2,
      U.employee,
    ]);
  });

  afterAll(async () => {
    await db?.close();
  });

  describe("last active admin (applies to everyone, service_role included)", () => {
    it("a sole admin cannot be demoted, deactivated or deleted by postgres", async () => {
      await reset([U.admin1]);
      await db.as("postgres", async () => {
        expect(await db.errorCode(() => q("update public.staff set role='employee' where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(() => q("update public.staff set active=false where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(() => q("delete from public.staff where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
      });
      const r = await q("select role, active from public.staff where user_id=$1", [U.admin1]);
      expect(r.rows[0]).toEqual({ role: "admin", active: true });
    });

    it("service_role CANNOT bypass the last-admin rule", async () => {
      await reset([U.admin1]);
      await asServiceRole(null, async () => {
        expect(await db.errorCode(() => q("update public.staff set role='employee' where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(() => q("update public.staff set active=false where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(() => q("delete from public.staff where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
      });
    });

    it("deleting the auth user (FK cascade) of the last admin is refused", async () => {
      await reset([U.admin1]);
      await db.as("postgres", async () => {
        expect(await db.errorCode(() => q("delete from auth.users where id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
      });
    });

    it("an inactive admin does not count: the only ACTIVE admin stays protected", async () => {
      await reset([U.admin1]);
      await q("insert into public.staff (user_id, role, active) values ($1,'admin',false)", [U.admin2]);
      await db.as("postgres", async () => {
        expect(await db.errorCode(() => q("update public.staff set active=false where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(() => q("update public.staff set role='employee' where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
      });
    });

    it("with two admins, one can be demoted by the other", async () => {
      await reset([U.admin1, U.admin2]);
      await db.as(U.admin1, async () => {
        const r = await q("update public.staff set role='employee' where user_id=$1", [U.admin2]);
        expect(r.rowCount).toBe(1);
      });
    });

    it("with two admins, one can be deactivated by the other, and then the other is the last", async () => {
      await reset([U.admin1, U.admin2]);
      await db.as(U.admin1, async () => {
        expect((await q("update public.staff set active=false where user_id=$1", [U.admin2])).rowCount).toBe(1);
        // admin1 is now the last active admin; self rule also applies, last-admin rule applies to anyone.
        expect(await db.errorCode(() => q("update public.staff set role='employee' where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
      });
    });

    it("employees and non-admin changes never trip the guard", async () => {
      await reset([U.admin1]);
      await q("update public.staff set role='admin' where user_id=$1", [U.employee]);
      await q("update public.staff set active=false where user_id=$1", [U.employee]);
      await q("update public.staff set full_name='New name' where user_id=$1", [U.admin1]);
    });
  });

  describe("self-demotion rule (admin cannot demote/deactivate THEMSELVES)", () => {
    it("an admin cannot demote themselves even when another admin exists", async () => {
      await reset([U.admin1, U.admin2]);
      await db.as(U.admin1, async () => {
        expect(await db.errorCode(() => q("update public.staff set role='employee' where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
      });
    });

    it("an admin cannot deactivate themselves even when another admin exists", async () => {
      await reset([U.admin1, U.admin2]);
      await db.as(U.admin1, async () => {
        expect(await db.errorCode(() => q("update public.staff set active=false where user_id=$1", [U.admin1]))).toBe(CHECK_VIOLATION);
      });
    });

    it("an admin can still edit their own full name", async () => {
      await reset([U.admin1, U.admin2]);
      await db.as(U.admin1, async () => {
        expect((await q("update public.staff set full_name='Renamed' where user_id=$1", [U.admin1])).rowCount).toBe(1);
      });
    });

    it("service_role CAN bypass the self rule (two admins, acting as one of them)", async () => {
      await reset([U.admin1, U.admin2]);
      await asServiceRole(U.admin1, async () => {
        const r = await q("update public.staff set role='employee' where user_id=$1", [U.admin1]);
        expect(r.rowCount).toBe(1);
      });
    });
  });

  describe("existing behaviour", () => {
    it("employee still cannot change roles", async () => {
      await reset([U.admin1]);
      await db.as(U.employee, async () => {
        expect((await q("update public.staff set role='admin' where user_id=$1", [U.employee])).rowCount).toBe(0);
      });
    });

    it("user_id cannot be reassigned", async () => {
      await reset([U.admin1, U.admin2]);
      await db.as("postgres", async () => {
        expect(await db.errorCode(() => q("update public.staff set user_id=$1 where user_id=$2", [U.admin2, U.employee]))).toBeDefined();
      });
    });
  });
});
