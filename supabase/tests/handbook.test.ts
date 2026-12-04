import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping handbook tests.\n");
}

const U = {
  patient: "00000000-0000-0000-0000-00000000000a",
  employee: "00000000-0000-0000-0000-0000000000e1",
  inactiveEmployee: "00000000-0000-0000-0000-0000000000e2",
  admin: "00000000-0000-0000-0000-0000000000ad",
  inactiveAdmin: "00000000-0000-0000-0000-0000000000ae",
};
const INSUFFICIENT_PRIVILEGE = "42501";
const CHECK_VIOLATION = "23514";
const UNIQUE_VIOLATION = "23505";

describe.skipIf(!enabled)("handbook_articles", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  const slugs = async () =>
    (await q("select slug from public.handbook_articles order by slug")).rows.map((r) => r.slug as string);

  beforeAll(async () => {
    db = await createTestDb();
    await q(
      `insert into auth.users (id, email) values ($1,'p@x.test'),($2,'e@x.test'),($3,'e2@x.test'),($4,'a@x.test'),($5,'i@x.test')`,
      [U.patient, U.employee, U.inactiveEmployee, U.admin, U.inactiveAdmin],
    );
    await q(
      `insert into public.staff (user_id, full_name, role, active) values
        ($1,'Emp','employee',true),($2,'Old emp','employee',false),($3,'Adm','admin',true),($4,'Old','admin',false)`,
      [U.employee, U.inactiveEmployee, U.admin, U.inactiveAdmin],
    );
    await q(
      `insert into public.handbook_articles (slug, title, category, body, published) values
        ('odeme-oncesi','Ödeme öncesi','Satış','Metin',true),('taslak','Taslak','Genel','Gizli',false)`,
    );
  });

  afterAll(async () => {
    await db?.close();
  });

  it("has RLS enabled", async () => {
    const r = await q("select relrowsecurity from pg_class where oid = 'public.handbook_articles'::regclass");
    expect(r.rows[0].relrowsecurity).toBe(true);
  });

  describe("reading", () => {
    it("anon has no access at all", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("select slug from public.handbook_articles"))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("a patient sees nothing, not even published articles", async () => {
      await db.as(U.patient, async () => {
        expect(await slugs()).toEqual([]);
      });
    });

    it("an active employee sees published articles only", async () => {
      await db.as(U.employee, async () => {
        expect(await slugs()).toEqual(["odeme-oncesi"]);
      });
    });

    it("inactive staff see nothing", async () => {
      for (const who of [U.inactiveEmployee, U.inactiveAdmin]) {
        await db.as(who, async () => {
          expect(await slugs()).toEqual([]);
        });
      }
    });

    it("an admin sees drafts too", async () => {
      await db.as(U.admin, async () => {
        expect(await slugs()).toEqual(["odeme-oncesi", "taslak"]);
      });
    });
  });

  describe("writing", () => {
    it("anon has no write privilege", async () => {
      await db.as("anon", async () => {
        expect(
          await db.errorCode(() => q("insert into public.handbook_articles (slug, title) values ('x','X')")),
        ).toBe(INSUFFICIENT_PRIVILEGE);
        expect(await db.errorCode(() => q("delete from public.handbook_articles"))).toBe(INSUFFICIENT_PRIVILEGE);
      });
    });

    it("patients, employees and inactive admins cannot insert, update or delete", async () => {
      for (const who of [U.patient, U.employee, U.inactiveAdmin]) {
        await db.as(who, async () => {
          expect(
            await db.errorCode(() => q("insert into public.handbook_articles (slug, title) values ('x','X')")),
            who,
          ).toBe(INSUFFICIENT_PRIVILEGE);
          expect((await q("update public.handbook_articles set title = 'h'")).rowCount, who).toBe(0);
          expect((await q("delete from public.handbook_articles")).rowCount, who).toBe(0);
        });
      }
      expect(await slugs()).toEqual(["odeme-oncesi", "taslak"]);
    });

    it("an employee cannot publish a draft", async () => {
      await db.as(U.employee, async () => {
        expect((await q("update public.handbook_articles set published = true where slug = 'taslak'")).rowCount).toBe(0);
      });
      expect((await q("select published from public.handbook_articles where slug = 'taslak'")).rows[0].published).toBe(
        false,
      );
    });

    it("an admin can insert, update (publish) and delete; updated_at is set by the trigger", async () => {
      await db.as(U.admin, async () => {
        await q("insert into public.handbook_articles (slug, title, updated_by) values ('yeni','Yeni',$1)", [U.admin]);
        const before = await q("select category, published from public.handbook_articles where slug = 'yeni'");
        expect(before.rows[0]).toEqual({ category: "Genel", published: false });
        await q("update public.handbook_articles set published = true, updated_at = '2000-01-01' where slug = 'yeni'");
        const after = await q("select published, updated_at from public.handbook_articles where slug = 'yeni'");
        expect(after.rows[0].published).toBe(true);
        expect(new Date(after.rows[0].updated_at).getFullYear()).toBeGreaterThan(2020);
        expect((await q("delete from public.handbook_articles where slug = 'yeni'")).rowCount).toBe(1);
      });
    });

    it("deleting the auth user keeps the article and clears updated_by", async () => {
      await q("insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1','f@x.test')");
      await q(
        "insert into public.handbook_articles (slug, title, updated_by) values ('byuser','T','00000000-0000-0000-0000-0000000000f1')",
      );
      await q("delete from auth.users where id = '00000000-0000-0000-0000-0000000000f1'");
      const r = await q("select updated_by from public.handbook_articles where slug = 'byuser'");
      expect(r.rows[0].updated_by).toBeNull();
      await q("delete from public.handbook_articles where slug = 'byuser'");
    });
  });

  describe("constraints", () => {
    const insert = (slug: string, title = "T", category = "Genel") => () =>
      q("insert into public.handbook_articles (slug, title, category) values ($1, $2, $3)", [slug, title, category]);

    it("rejects malformed slugs", () =>
      db.as("postgres", async () => {
        for (const bad of ["", "A", "a b", "a_b", "-a", "a-", "a--b", "a/b", "ü", "a".repeat(81)]) {
          expect(await db.errorCode(insert(bad)), JSON.stringify(bad)).toBe(CHECK_VIOLATION);
        }
      }));

    it("accepts the 80 character slug limit", () =>
      db.as("postgres", async () => {
        expect(await db.errorCode(insert("a".repeat(80)))).toBeUndefined();
      }));

    it("rejects blank titles and categories, overlong summaries and duplicate slugs", () =>
      db.as("postgres", async () => {
        expect(await db.errorCode(insert("t1", "   "))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(insert("t2", "T", " "))).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(insert("t3", "T", "x".repeat(61)))).toBe(CHECK_VIOLATION);
        expect(
          await db.errorCode(() =>
            q("insert into public.handbook_articles (slug, title, summary) values ('t4','T',$1)", ["x".repeat(301)]),
          ),
        ).toBe(CHECK_VIOLATION);
        expect(await db.errorCode(insert("taslak"))).toBe(UNIQUE_VIOLATION);
      }));
  });
});

describe.skipIf(!enabled)("supabase/seed/handbook_starter.sql", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  const SQL = readFileSync(join(process.cwd(), "supabase/seed/handbook_starter.sql"), "utf8");

  beforeAll(async () => {
    db = await createTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });

  it("adds draft articles only, idempotently, and never overwrites an existing one", async () => {
    await q(SQL);
    const first = await q("select slug, published from public.handbook_articles order by slug");
    expect(first.rows).toEqual([
      { slug: "odemeden-once-ve-sonra", published: false },
      { slug: "rehber-nasil-yazilir", published: false },
    ]);
    await q("update public.handbook_articles set body = 'Gerçek metin', published = true where slug = 'rehber-nasil-yazilir'");
    await q(SQL);
    const r = await q("select body, published from public.handbook_articles where slug = 'rehber-nasil-yazilir'");
    expect(r.rows[0]).toEqual({ body: "Gerçek metin", published: true });
    expect((await q("select count(*)::int as n from public.handbook_articles")).rows[0].n).toBe(2);
  });
});
