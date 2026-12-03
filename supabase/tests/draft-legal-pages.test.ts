import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping draft legal pages seed tests.\n");
}

const SQL = readFileSync(join(process.cwd(), "supabase/seed/draft_legal_pages.sql"), "utf8");
const SLUGS = ["cookies", "distance-sales", "privacy", "terms"];

describe.skipIf(!enabled)("supabase/seed/draft_legal_pages.sql", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);

  beforeAll(async () => {
    db = await createTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });

  it("creates four unpublished draft pages, idempotently", async () => {
    await q(SQL);
    await q(SQL);
    const r = await q("select slug, body, published from public.site_pages order by slug");
    expect(r.rows.map((x) => x.slug)).toEqual(SLUGS);
    for (const row of r.rows) {
      expect(row.published).toBe(false);
      expect(row.body).toContain("DRAFT – NOT LEGAL ADVICE – DO NOT PUBLISH UNTIL REVIEWED");
      expect(row.body).toContain("[to be written by the lawyer]");
    }
  });

  it("never overwrites a page that was published", async () => {
    await q("update public.site_pages set published = true, body = 'Real text' where slug = 'terms'");
    await q(SQL);
    const r = await q("select body, published from public.site_pages where slug = 'terms'");
    expect(r.rows[0]).toEqual({ body: "Real text", published: true });
  });
});
