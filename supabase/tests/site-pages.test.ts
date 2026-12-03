import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping site_pages tests.\n");
}

const U = {
  patient: "00000000-0000-0000-0000-00000000000a",
  employee: "00000000-0000-0000-0000-0000000000e1",
  admin: "00000000-0000-0000-0000-0000000000ad",
  inactiveAdmin: "00000000-0000-0000-0000-0000000000ae",
};
const INSUFFICIENT_PRIVILEGE = "42501";
const CHECK_VIOLATION = "23514";
const UNIQUE_VIOLATION = "23505";

describe.skipIf(!enabled)("site_pages", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  const slugs = async () =>
    (await q("select slug from public.site_pages order by slug")).rows.map((r) => r.slug as string);

  beforeAll(async () => {
    db = await createTestDb();
    await q(
      `insert into auth.users (id, email) values ($1,'p@x.test'),($2,'e@x.test'),($3,'a@x.test'),($4,'i@x.test')`,
      [U.patient, U.employee, U.admin, U.inactiveAdmin],
    );
    await q(
      `insert into public.staff (user_id, full_name, role, active) values
        ($1,'Emp','employee',true),($2,'Adm','admin',true),($3,'Old','admin',false)`,
      [U.employee, U.admin, U.inactiveAdmin],
    );
    await q(
      `insert into public.site_pages (slug, title, body, published) values
        ('about','About','Hello',true),('draft','Draft','Secret',false)`,
    );
  });

  afterAll(async () => {
    await db?.close();
  });

  it("starts with no seeded pages besides the test rows", async () => {
    expect(await slugs()).toEqual(["about", "draft"]);
  });

  it("has RLS enabled", async () => {
    const r = await q("select relrowsecurity from pg_class where oid = 'public.site_pages'::regclass");
    expect(r.rows[0].relrowsecurity).toBe(true);
  });

  describe("reading", () => {
    it("anon sees only published pages", async () => {
      await db.as("anon", async () => {
        expect(await slugs()).toEqual(["about"]);
        const r = await q("select slug from public.site_pages where slug = 'draft'");
        expect(r.rowCount).toBe(0);
      });
    });

    it("a patient (non-staff authenticated user) sees only published pages", async () => {
      await db.as(U.patient, async () => {
        expect(await slugs()).toEqual(["about"]);
      });
    });

    it("an employee sees drafts too", async () => {
      await db.as(U.employee, async () => {
        expect(await slugs()).toEqual(["about", "draft"]);
      });
    });

    it("an admin sees everything", async () => {
      await db.as(U.admin, async () => {
        expect(await slugs()).toEqual(["about", "draft"]);
      });
    });

    it("an inactive admin is treated like a patient", async () => {
      await db.as(U.inactiveAdmin, async () => {
        expect(await slugs()).toEqual(["about"]);
      });
    });
  });

  describe("writing", () => {
    it("anon has no write privilege", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("insert into public.site_pages (slug, title) values ('x','X')"))).toBe(
          INSUFFICIENT_PRIVILEGE,
        );
        expect(await db.errorCode(() => q("update public.site_pages set title = 'h'"))).toBe(INSUFFICIENT_PRIVILEGE);
        expect(await db.errorCode(() => q("delete from public.site_pages"))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("patients cannot insert, update or delete", async () => {
      await db.as(U.patient, async () => {
        expect(await db.errorCode(() => q("insert into public.site_pages (slug, title) values ('x','X')"))).toBe(
          INSUFFICIENT_PRIVILEGE,
        );
        expect((await q("update public.site_pages set title = 'h' where slug = 'about'")).rowCount).toBe(0);
        expect((await q("delete from public.site_pages where slug = 'about'")).rowCount).toBe(0);
      });
      expect((await q("select title from public.site_pages where slug = 'about'")).rows[0].title).toBe("About");
    });

    it("employees can read but not insert, update or delete", async () => {
      await db.as(U.employee, async () => {
        expect(await db.errorCode(() => q("insert into public.site_pages (slug, title) values ('x','X')"))).toBe(
          INSUFFICIENT_PRIVILEGE,
        );
        expect((await q("update public.site_pages set title = 'h' where slug = 'draft'")).rowCount).toBe(0);
        expect((await q("delete from public.site_pages where slug = 'draft'")).rowCount).toBe(0);
      });
      expect((await q("select title from public.site_pages where slug = 'draft'")).rows[0].title).toBe("Draft");
    });

    it("an inactive admin cannot write", async () => {
      await db.as(U.inactiveAdmin, async () => {
        expect(await db.errorCode(() => q("insert into public.site_pages (slug, title) values ('x','X')"))).toBe(
          INSUFFICIENT_PRIVILEGE,
        );
      });
    });

    it("an admin can insert, update (publish) and delete, and updated_by/updated_at are kept", async () => {
      await db.as(U.admin, async () => {
        await q("insert into public.site_pages (slug, title, updated_by) values ('terms','Terms',$1)", [U.admin]);
        const before = await q("select updated_at, body, published from public.site_pages where slug = 'terms'");
        expect(before.rows[0].body).toBe("");
        expect(before.rows[0].published).toBe(false);
        await q("update public.site_pages set published = true, updated_by = $1 where slug = 'terms'", [U.admin]);
        const after = await q("select updated_at, published, updated_by from public.site_pages where slug = 'terms'");
        expect(after.rows[0].published).toBe(true);
        expect(after.rows[0].updated_by).toBe(U.admin);
        expect(new Date(after.rows[0].updated_at).getTime()).toBeGreaterThanOrEqual(
          new Date(before.rows[0].updated_at).getTime(),
        );
        expect((await q("delete from public.site_pages where slug = 'terms'")).rowCount).toBe(1);
      });
    });

    it("the updated_at trigger overrides a value sent by the client", async () => {
      await db.as(U.admin, async () => {
        await q("update public.site_pages set title = 'About 2', updated_at = '2000-01-01' where slug = 'about'");
        const r = await q("select updated_at from public.site_pages where slug = 'about'");
        expect(new Date(r.rows[0].updated_at).getFullYear()).toBeGreaterThan(2020);
      });
    });

    it("deleting the auth user keeps the page and clears updated_by", async () => {
      await q("insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1','f@x.test')");
      await q("insert into public.site_pages (slug, title, updated_by) values ('byuser','T','00000000-0000-0000-0000-0000000000f1')");
      await q("delete from auth.users where id = '00000000-0000-0000-0000-0000000000f1'");
      const r = await q("select updated_by from public.site_pages where slug = 'byuser'");
      expect(r.rows[0].updated_by).toBeNull();
      await q("delete from public.site_pages where slug = 'byuser'");
    });
  });

  describe("constraints", () => {
    const insert = (slug: string) => () =>
      q("insert into public.site_pages (slug, title) values ($1, 'T')", [slug]);

    it("rejects malformed slugs", () => db.as("postgres", async () => {
      for (const bad of ["", "A", "a b", "a_b", "-a", "a-", "a--b", "a/b", "../x", "ü", "a".repeat(65)]) {
        expect(await db.errorCode(insert(bad)), JSON.stringify(bad)).toBe(CHECK_VIOLATION);
      }
    }));

    it("accepts well-formed slugs including the 64 character limit", () => db.as("postgres", async () => {
      for (const ok of ["a", "about-us", "terms-2026", "a".repeat(64)]) {
        expect(await db.errorCode(insert(ok)), ok).toBeUndefined();
      }
    }));

    it("rejects duplicate slugs and null titles", () => db.as("postgres", async () => {
      expect(await db.errorCode(insert("about"))).toBe(UNIQUE_VIOLATION);
      expect(await db.errorCode(() => q("insert into public.site_pages (slug) values ('notitle')"))).toBe("23502");
    }));
  });
});
