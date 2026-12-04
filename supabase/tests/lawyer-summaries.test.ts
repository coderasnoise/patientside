import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping lawyer summary tests.\n");
}

describe.skipIf(!enabled)("lawyer_summaries (task 3.13)", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  let admin: string;
  let employee: string;
  let patient: string;
  let contact: string;
  let period: string;

  async function mkUser() {
    const id = randomUUID();
    await q("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@x.test`]);
    return id;
  }

  beforeAll(async () => {
    db = await createTestDb();
    admin = await mkUser();
    employee = await mkUser();
    patient = await mkUser();
    await q("insert into public.staff (user_id, role) values ($1,'admin'), ($2,'employee')", [admin, employee]);
    const pkg = (await q("insert into public.packages (name, duration_days) values ('Pkg', 30) returning id")).rows[0].id;
    contact = (
      await q(
        "insert into public.contacts (user_id, full_name, email, phone_e164, status) values ($1,'Jane','j@x.test','+447700900111','patient') returning id",
        [patient],
      )
    ).rows[0].id;
    period = (
      await q(
        "insert into public.service_periods (contact_id, package_id, starts_at, ends_at) values ($1,$2, now(), now() + interval '30 days') returning id",
        [contact, pkg],
      )
    ).rows[0].id;
  });
  afterAll(async () => {
    await db?.close();
  });

  const insertSummary = () =>
    q("insert into public.lawyer_summaries (service_period_id, ai_draft, body, model) values ($1,'AI','AI','m') returning *", [
      period,
    ]);

  it("staff create a draft; status, approval and sending cannot be set on insert", async () => {
    await db.as(employee, async () => {
      const row = (
        await q(
          `insert into public.lawyer_summaries (service_period_id, ai_draft, body) values ($1,'AI','AI') returning *`,
          [period],
        )
      ).rows[0];
      expect(row.status).toBe("draft");
      expect(row.created_by).toBe(employee);
      expect(row.approved_at).toBeNull();
      // Columns outside the insert grant are refused.
      expect(
        await db.errorCode(() =>
          q(`insert into public.lawyer_summaries (service_period_id, ai_draft, body, status) values ($1,'a','a','approved')`, [period]),
        ),
      ).toBe("42501");
      expect(
        await db.errorCode(() =>
          q(`insert into public.lawyer_summaries (service_period_id, ai_draft, body, sent_at, sent_to) values ($1,'a','a',now(),'x')`, [period]),
        ),
      ).toBe("42501");
    });
  });

  it("patients and anon see nothing and cannot write", async () => {
    await db.as("postgres", async () => {
      await insertSummary();
    });
    await db.as(patient, async () => {
      expect(
        await db.errorCode(() =>
          q("insert into public.lawyer_summaries (service_period_id, ai_draft, body, model) values ($1,'a','a','m')", [period]),
        ),
      ).toBe("42501");
      expect((await q("select * from public.lawyer_summaries")).rowCount).toBe(0);
    });
    await db.as("anon", async () => {
      expect(await db.errorCode(() => q("select * from public.lawyer_summaries"))).toBe("42501");
    });
  });

  it("approval stamps who and when; editing the text sends it back to draft", async () => {
    await db.as(employee, async () => {
      const id = (await insertSummary()).rows[0].id;
      const approved = (await q("update public.lawyer_summaries set status='approved' where id=$1 returning *", [id])).rows[0];
      expect(approved.status).toBe("approved");
      expect(approved.approved_by).toBe(employee);
      expect(approved.approved_at).not.toBeNull();

      const edited = (await q("update public.lawyer_summaries set body='Düzeltildi' where id=$1 returning *", [id])).rows[0];
      expect(edited.status).toBe("draft");
      expect(edited.approved_by).toBeNull();
      expect(edited.approved_at).toBeNull();

      // Edit and approve in one statement is not an approval of the new text.
      const both = (
        await q("update public.lawyer_summaries set body='Yeni', status='approved' where id=$1 returning *", [id])
      ).rows[0];
      expect(both.status).toBe("draft");

      // Staff cannot touch approval or sending columns directly.
      expect(await db.errorCode(() => q("update public.lawyer_summaries set approved_at=now() where id=$1", [id]))).toBe("42501");
      expect(await db.errorCode(() => q("update public.lawyer_summaries set sent_at=now(), sent_to='x' where id=$1", [id]))).toBe("42501");
    });
  });

  it("only an approved summary can be marked sent, and a sent one is frozen", async () => {
    await db.as("service_role", async () => {
      const id = (await insertSummary()).rows[0].id;
      expect(
        await db.errorCode(() => q("update public.lawyer_summaries set sent_at=now(), sent_to='law@x.test' where id=$1", [id])),
      ).toBe("23514");
      await q("update public.lawyer_summaries set status='approved' where id=$1", [id]);
      await q("update public.lawyer_summaries set sent_at=now(), sent_to='law@x.test' where id=$1", [id]);
      expect(await db.errorCode(() => q("update public.lawyer_summaries set body='x' where id=$1", [id]))).toBe("42501");
    });
  });

  it("only admins delete", async () => {
    await db.as(employee, async () => {
      const id = (await insertSummary()).rows[0].id;
      expect((await q("delete from public.lawyer_summaries where id=$1", [id])).rowCount).toBe(0);
    });
    await db.as(admin, async () => {
      const id = (await insertSummary()).rows[0].id;
      expect((await q("delete from public.lawyer_summaries where id=$1", [id])).rowCount).toBe(1);
    });
  });

  it("anonymizing the contact deletes its summaries", async () => {
    await db.as("postgres", async () => {
      await insertSummary();
      const res = (await q("select public.anonymize_contact($1) as r", [contact])).rows[0].r;
      expect(res.status).toBe("anonymized");
      const left = await q(
        "select count(*)::int as n from public.lawyer_summaries where service_period_id=$1",
        [period],
      );
      expect(left.rows[0].n).toBe(0);
    });
  });
});
