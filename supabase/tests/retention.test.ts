import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping retention tests.\n");
}

describe.skipIf(!enabled)("retention (task 4.10)", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  let pkg: string;
  let seq = 0;

  async function mkUser(email: string) {
    const id = randomUUID();
    await q("insert into auth.users (id, email) values ($1,$2)", [id, email]);
    return id;
  }
  async function mkContact(o: {
    status?: string;
    user?: string | null;
    createdDays?: number;
    lastMessageDays?: number | null;
    phone?: string | null;
  } = {}) {
    seq += 1;
    const id = randomUUID();
    await q(
      `insert into public.contacts (id, user_id, phone_e164, phone_verified_at, full_name, email, country, status,
         payment_followup_consent, service_messages_consent, consent_recorded_at, created_at, last_message_at)
       values ($1,$2,$3,now(),$4,$5,'GB',$6,true,true,now(), now() - make_interval(days => $7),
         case when $8::int is null then null else now() - make_interval(days => $8::int) end)`,
      [
        id,
        o.user ?? null,
        o.phone === undefined ? `+4477009${String(30000 + seq)}` : o.phone,
        `Name ${seq}`,
        `n${seq}@x.test`,
        o.status ?? "lead",
        o.createdDays ?? 0,
        o.lastMessageDays ?? null,
      ],
    );
    return id;
  }
  // endedMonthsAgo: months before now() at which the period ended (fractional via days).
  async function mkPeriod(contact: string, endedDaysAgo: number, status = "completed", paid = true) {
    const pay = randomUUID();
    await q(
      `insert into public.payments (id, contact_id, package_id, currency, amount_minor, status, provider_payment_id, paid_at)
       values ($1,$2,$3,'GBP',10000,'succeeded',$4, now())`,
      [pay, contact, pkg, `pp-${pay}`],
    );
    const per = randomUUID();
    await q(
      `insert into public.service_periods (id, contact_id, package_id, payment_id, starts_at, ends_at, status)
       values ($1,$2,$3,$4, now() - make_interval(days => $5 + 30), now() - make_interval(days => $5), $6)`,
      [per, contact, pkg, paid ? pay : null, endedDaysAgo, status],
    );
    return { pay, per };
  }
  const plan = async () => (await q("select public.retention_plan() as p")).rows[0].p;
  const exists = async (id: string) => (await q("select 1 from public.contacts where id=$1", [id])).rowCount === 1;
  const contactRow = async (id: string) => (await q("select * from public.contacts where id=$1", [id])).rows[0];
  async function snapshot() {
    const out: Record<string, string> = {};
    for (const t of ["contacts", "payments", "service_periods", "lawyer_assignments", "consent_records", "phone_verifications", "auth_deletions_pending"]) {
      out[t] = (await q(`select count(*)::text || ':' || coalesce(md5(string_agg(x::text, '|' order by x::text)), '') as h from public.${t} x`)).rows[0].h;
    }
    out.users = (await q("select count(*)::text as h from auth.users")).rows[0].h;
    return out;
  }

  beforeAll(async () => {
    db = await createTestDb();
    pkg = (await q("insert into public.packages (name, duration_days) values ('Pkg', 30) returning id")).rows[0].id;
  });
  afterAll(async () => {
    await db?.close();
  });

  describe("privileges", () => {
    const fns = [
      "public.anonymize_contact('00000000-0000-0000-0000-000000000000')",
      "public.retention_plan()",
      "public.run_retention(false)",
      "public.confirm_auth_deletions('{}')",
    ];
    it("anon and authenticated cannot execute any of them; service_role can", async () => {
      for (const f of fns) {
        for (const who of ["anon", "00000000-0000-0000-0000-0000000000f1"]) {
          await db.as(who, async () => {
            expect(await db.errorCode(() => q(`select ${f}`)), `${who} ${f}`).toBe("42501");
          });
        }
        await db.as("service_role", async () => {
          expect(await db.errorCode(() => q(`select ${f}`)), f).toBeUndefined();
        });
      }
    });
    it("auth_deletions_pending is server only", async () => {
      await db.as("anon", async () => {
        expect(await db.errorCode(() => q("select * from public.auth_deletions_pending"))).toBe("42501");
      });
      await db.as("00000000-0000-0000-0000-0000000000f1", async () => {
        expect(await db.errorCode(() => q("select * from public.auth_deletions_pending"))).toBe("42501");
      });
    });
    it("all four functions are SECURITY DEFINER with an empty search_path", async () => {
      const r = await q(
        `select proname, prosecdef, proconfig from pg_proc
          where pronamespace = 'public'::regnamespace
            and proname in ('anonymize_contact','retention_plan','run_retention','confirm_auth_deletions')`,
      );
      expect(r.rowCount).toBe(4);
      for (const row of r.rows) {
        expect(row.prosecdef).toBe(true);
        expect(row.proconfig).toContain("search_path=\"\"");
      }
    });
  });

  describe("retention_plan boundaries", () => {
    it("stale leads: 89 days kept, 91 days listed; last_message_at wins over created_at", async () => {
      const young = await mkContact({ createdDays: 89 });
      const old = await mkContact({ createdDays: 91 });
      const oldButRecentMessage = await mkContact({ createdDays: 400, lastMessageDays: 10 });
      const oldMessage = await mkContact({ createdDays: 5, lastMessageDays: 100 });
      const p = await plan();
      expect(p.stale_leads.ids).toContain(old);
      expect(p.stale_leads.ids).toContain(oldMessage);
      expect(p.stale_leads.ids).not.toContain(young);
      expect(p.stale_leads.ids).not.toContain(oldButRecentMessage);
      expect(p.stale_leads.count).toBe(p.stale_leads.ids.length);
    });

    it("stale leads: never accounts, payments (any status), periods, patients or anonymized rows", async () => {
      const u = await mkUser("acct@x.test");
      const account = await mkContact({ user: u, createdDays: 200 });
      const withPending = await mkContact({ createdDays: 200 });
      await q(
        `insert into public.payments (contact_id, package_id, currency, amount_minor, status) values ($1,$2,'GBP',100,'pending')`,
        [withPending, pkg],
      );
      const patientStatus = await mkContact({ createdDays: 200, status: "patient" });
      const withPeriod = await mkContact({ createdDays: 200 });
      await mkPeriod(withPeriod, 5, "active");
      const ids = (await plan()).stale_leads.ids;
      for (const id of [account, withPending, patientStatus, withPeriod]) expect(ids).not.toContain(id);
    });

    it("ended patients: 11 months kept, 13 months listed", async () => {
      const a = await mkContact({ status: "completed" });
      await mkPeriod(a, 11 * 30);
      const b = await mkContact({ status: "completed" });
      await mkPeriod(b, 13 * 31);
      const ids = (await plan()).ended_patients.ids;
      expect(ids).toContain(b);
      expect(ids).not.toContain(a);
    });

    it("ended patients: an OLD ended period plus a NEWER period protects the whole contact", async () => {
      const both = await mkContact({ status: "patient" });
      await mkPeriod(both, 500);
      await mkPeriod(both, -20, "active"); // still running
      const recentlyEnded = await mkContact({ status: "patient" });
      await mkPeriod(recentlyEnded, 500);
      await mkPeriod(recentlyEnded, 100, "completed"); // newer, ended 100 days ago
      const oldOnlyActive = await mkContact({ status: "patient" });
      await mkPeriod(oldOnlyActive, 500, "active"); // 'active' status blocks, by design
      const ids = (await plan()).ended_patients.ids;
      for (const id of [both, recentlyEnded, oldOnlyActive]) expect(ids).not.toContain(id);
    });

    it("ended patients: a recent pending payment postpones, a person without periods is not listed", async () => {
      const pending = await mkContact({ status: "patient" });
      await mkPeriod(pending, 500);
      await q(
        `insert into public.payments (contact_id, package_id, currency, amount_minor, status) values ($1,$2,'GBP',100,'pending')`,
        [pending, pkg],
      );
      const noPeriod = await mkContact({ status: "patient", createdDays: 1000 });
      const ids = (await plan()).ended_patients.ids;
      expect(ids).not.toContain(pending);
      expect(ids).not.toContain(noPeriod);
    });

    it("stale unpaid accounts are only counted, never listed", async () => {
      const before = (await plan()).stale_unpaid_accounts;
      const u = await mkUser("unpaid@x.test");
      await mkContact({ user: u, createdDays: 91 });
      const u2 = await mkUser("fresh@x.test");
      await mkContact({ user: u2, createdDays: 10 });
      const p = await plan();
      expect(p.stale_unpaid_accounts).toBe(before + 1);
      expect(p).not.toHaveProperty("stale_unpaid_accounts.ids");
    });
  });

  describe("dry run", () => {
    it("is the default and changes nothing (row counts and hashes identical)", async () => {
      const u = await mkUser("dry@x.test");
      const c = await mkContact({ user: u, status: "completed" });
      await mkPeriod(c, 600);
      await mkContact({ createdDays: 300 });
      const before = await snapshot();
      const noArg = (await q("select public.run_retention() as r")).rows[0].r;
      const explicit = (await q("select public.run_retention(false) as r")).rows[0].r;
      expect(await snapshot()).toEqual(before);
      for (const r of [noArg, explicit]) {
        expect(r.applied).toBe(false);
        expect(r.stale_leads.count).toBeGreaterThan(0);
        expect(r.ended_patients.ids).toContain(c);
      }
    });
    it("null is not treated as apply", async () => {
      const before = await snapshot();
      const r = (await q("select public.run_retention(null) as r")).rows[0].r;
      expect(r.applied).toBe(false);
      expect(await snapshot()).toEqual(before);
    });
  });

  describe("anonymize_contact", () => {
    it("removes identifiers, keeps payments/periods/consent proof, deletes lawyers and verifications", async () => {
      const u = await mkUser("pat@x.test");
      const c = await mkContact({ user: u, status: "patient" });
      const { pay, per } = await mkPeriod(c, 10, "active");
      await q("insert into public.lawyer_assignments (service_period_id, lawyer_name, lawyer_contact, cost_minor) values ($1,'Law Yer','+90555',5000)", [per]);
      await q(
        "insert into public.phone_verifications (user_id, phone_e164, code_hash, expires_at) values ($1,'+447700900999','h', now())",
        [u],
      );
      await q("insert into public.consent_records (user_id, contact_id, kind, granted, text_version) values ($1,$2,'service_messages',true,'v1')", [u, c]);
      await q("insert into public.consent_records (user_id, contact_id, kind, granted, text_version) values ($1,null,'payment_followup',true,'v1')", [u]);
      const other = await mkContact();
      const otherBefore = await contactRow(other);

      const r = (await q("select public.anonymize_contact($1) as r", [c])).rows[0].r;
      expect(r).toEqual({ status: "anonymized", former_user_id: u });

      const row = await contactRow(c);
      expect(row).toMatchObject({
        full_name: null, email: null, phone_e164: null, phone_verified_at: null, country: null, user_id: null,
        payment_followup_consent: false, service_messages_consent: false, consent_recorded_at: null, status: "completed",
      });
      expect(row.anonymized_at).not.toBeNull();
      expect((await q("select 1 from public.payments where id=$1 and contact_id=$2 and amount_minor=10000", [pay, c])).rowCount).toBe(1);
      expect((await q("select 1 from public.service_periods where id=$1 and contact_id=$2", [per, c])).rowCount).toBe(1);
      expect((await q("select 1 from public.lawyer_assignments where service_period_id=$1", [per])).rowCount).toBe(0);
      expect((await q("select 1 from public.phone_verifications where user_id=$1", [u])).rowCount).toBe(0);
      const consents = (await q("select contact_id, user_id from public.consent_records where kind in ('service_messages','payment_followup') and (contact_id=$1 or user_id=$2)", [c, u])).rows;
      expect(consents.length).toBe(1);
      expect(consents[0]).toEqual({ contact_id: c, user_id: null });
      expect((await q("select count(*)::int n from public.consent_records where contact_id=$1", [c])).rows[0].n).toBe(1);
      expect((await q("select user_id from public.auth_deletions_pending where user_id=$1", [u])).rowCount).toBe(1);
      expect(await contactRow(other)).toEqual(otherBefore); // nobody else touched
    });

    it("keeps consent_records when the auth user is deleted afterwards", async () => {
      const u = await mkUser("cascade@x.test");
      const c = await mkContact({ user: u });
      await q("insert into public.consent_records (user_id, contact_id, kind, granted, text_version) values ($1,$2,'service_messages',true,'v1')", [u, c]);
      await q("select public.anonymize_contact($1)", [c]);
      await q("delete from auth.users where id=$1", [u]);
      expect((await q("select 1 from public.consent_records where contact_id=$1", [c])).rowCount).toBe(1);
    });

    it("is idempotent and reports unknown ids", async () => {
      const c = await mkContact();
      expect((await q("select public.anonymize_contact($1) r", [c])).rows[0].r.status).toBe("anonymized");
      const snap = await snapshot();
      expect((await q("select public.anonymize_contact($1) r", [c])).rows[0].r).toEqual({ status: "already_anonymized" });
      expect(await snapshot()).toEqual(snap);
      expect((await q("select public.anonymize_contact($1) r", [randomUUID()])).rows[0].r).toEqual({ status: "not_found" });
    });

    it("refuses staff members and changes nothing", async () => {
      const u = await mkUser("staff@x.test");
      await q("insert into public.staff (user_id, role) values ($1,'admin')", [u]);
      const c = await mkContact({ user: u });
      const snap = await snapshot();
      expect((await q("select public.anonymize_contact($1) r", [c])).rows[0].r).toEqual({ status: "is_staff" });
      expect(await snapshot()).toEqual(snap);
    });

    it("frees the unique phone number for a new registration", async () => {
      const phone = "+447700900777";
      const c = await mkContact({ phone });
      await expect(mkContact({ phone })).rejects.toMatchObject({ code: "23505" });
      await q("select public.anonymize_contact($1)", [c]);
      const again = await mkContact({ phone });
      expect((await contactRow(again)).phone_e164).toBe(phone);
      // several anonymized rows (all NULL phones) can coexist
      const c2 = await mkContact();
      await q("select public.anonymize_contact($1)", [c2]);
    });

    it("confirm_auth_deletions removes pending rows", async () => {
      const u = await mkUser("confirm@x.test");
      const c = await mkContact({ user: u });
      await q("select public.anonymize_contact($1)", [c]);
      expect((await q("select public.confirm_auth_deletions(array[$1::uuid]) n", [u])).rows[0].n).toBe(1);
      expect((await q("select public.confirm_auth_deletions(array[$1::uuid]) n", [u])).rows[0].n).toBe(0);
      expect((await q("select public.confirm_auth_deletions(null) n")).rows[0].n).toBe(0);
    });
  });

  describe("run_retention(true)", () => {
    it("deletes stale leads, anonymizes ended patients, spares everyone else, returns auth ids", async () => {
      await q("delete from public.auth_deletions_pending");
      const staleLead = await mkContact({ createdDays: 120 });
      const freshLead = await mkContact({ createdDays: 80 });
      const u = await mkUser("ended@x.test");
      const ended = await mkContact({ user: u, status: "completed" });
      const e = await mkPeriod(ended, 450);
      await q("insert into public.lawyer_assignments (service_period_id, lawyer_name) values ($1,'L')", [e.per]);
      const uKeep = await mkUser("keep@x.test");
      const keep = await mkContact({ user: uKeep, status: "patient" });
      const k1 = await mkPeriod(keep, 450);
      const k2 = await mkPeriod(keep, -10, "active");
      const uAcct = await mkUser("unpaid2@x.test");
      const unpaidAccount = await mkContact({ user: uAcct, createdDays: 500 });
      const uStaff = await mkUser("staff2@x.test");
      await q("insert into public.staff (user_id, role) values ($1,'employee')", [uStaff]);
      const staffContact = await mkContact({ user: uStaff, status: "completed" });
      await mkPeriod(staffContact, 700);

      const payments = (await q("select count(*)::int n from public.payments")).rows[0].n;
      const periods = (await q("select count(*)::int n from public.service_periods")).rows[0].n;

      const r = (await q("select public.run_retention(true) r")).rows[0].r;
      expect(r.applied).toBe(true);
      expect(r.deleted_leads).toBeGreaterThanOrEqual(1);
      expect(r.skipped).toBeGreaterThanOrEqual(1); // the staff member
      expect(r.auth_user_ids).toContain(u);
      expect(r.auth_user_ids).not.toContain(uKeep);
      expect(r.auth_user_ids).not.toContain(uStaff);
      expect(r.auth_user_ids).not.toContain(uAcct);

      expect(await exists(staleLead)).toBe(false);
      expect(await exists(freshLead)).toBe(true);
      expect(await exists(unpaidAccount)).toBe(true);
      expect((await contactRow(unpaidAccount)).email).not.toBeNull();
      expect((await contactRow(ended)).anonymized_at).not.toBeNull();
      expect((await contactRow(ended)).full_name).toBeNull();
      expect((await contactRow(keep)).email).not.toBeNull();
      expect((await contactRow(keep)).anonymized_at).toBeNull();
      expect((await contactRow(staffContact)).email).not.toBeNull();
      // payments and periods untouched (accounting)
      expect((await q("select count(*)::int n from public.payments")).rows[0].n).toBe(payments);
      expect((await q("select count(*)::int n from public.service_periods")).rows[0].n).toBe(periods);
      expect((await q("select 1 from public.payments where id=$1", [k1.pay])).rowCount).toBe(1);
      expect((await q("select 1 from public.payments where id=$1", [k2.pay])).rowCount).toBe(1);
      expect((await q("select 1 from public.lawyer_assignments where service_period_id=$1", [e.per])).rowCount).toBe(0);
    });

    it("a second apply finds nothing new, and still returns not-yet-confirmed auth ids", async () => {
      const r1 = (await q("select public.run_retention(true) r")).rows[0].r;
      expect(r1.deleted_leads).toBe(0);
      expect(r1.anonymized_patients).toBe(0);
      expect(r1.auth_user_ids.length).toBeGreaterThan(0);
      await q("select public.confirm_auth_deletions($1::uuid[])", [r1.auth_user_ids]);
      const r2 = (await q("select public.run_retention(true) r")).rows[0].r;
      expect(r2.auth_user_ids).toEqual([]);
    });
  });
});
