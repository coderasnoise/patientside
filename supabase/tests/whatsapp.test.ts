import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, testDatabaseUrl, type TestDb } from "./db-helper";

const enabled = Boolean(testDatabaseUrl);
if (!enabled) {
  process.stderr.write("[db tests] TEST_DATABASE_URL is not set: skipping WhatsApp tests.\n");
}

const ADMIN = "00000000-0000-0000-0000-0000000000a1";
const EMP_OWNER = "00000000-0000-0000-0000-0000000000e1"; // owns the advisor number
const EMP_OTHER = "00000000-0000-0000-0000-0000000000e2"; // owns nothing, advises the matched patient
const EMP_NONE = "00000000-0000-0000-0000-0000000000e3"; // owns nothing, advises nobody
const PATIENT = "00000000-0000-0000-0000-0000000000b1";

const PATIENT_PHONE = "+447700900123";

describe.skipIf(!enabled)("whatsapp inbox", () => {
  let db: TestDb;
  const q = (sql: string, params?: unknown[]) => db.client.query(sql, params);
  let advisorNumber: string;
  let generalNumber: string;
  let contact: string;

  const ingest = async (
    numberId: string,
    jid: string,
    phone: string | null,
    waId: string,
    fromMe: boolean,
    body: string,
  ) =>
    (
      await q("select public.wa_ingest_message($1,$2,$3,'Push',$4,$5,$6) as r", [numberId, jid, phone, waId, fromMe, body])
    ).rows[0].r as { status: string; chat_id?: string; contact_id?: string | null };

  beforeAll(async () => {
    db = await createTestDb();
    await q("insert into auth.users (id) values ($1),($2),($3),($4),($5)", [ADMIN, EMP_OWNER, EMP_OTHER, EMP_NONE, PATIENT]);
    await q(
      `insert into public.staff (user_id, full_name, role) values
       ($1,'Admin','admin'),($2,'Owner','employee'),($3,'Other','employee'),($4,'None','employee')`,
      [ADMIN, EMP_OWNER, EMP_OTHER, EMP_NONE],
    );
    advisorNumber = (
      await q("insert into public.wa_numbers (label, owner_staff_id) values ('Owner hattı',$1) returning id", [EMP_OWNER])
    ).rows[0].id;
    generalNumber = (
      await q("insert into public.wa_numbers (label, is_default) values ('Genel', true) returning id")
    ).rows[0].id;
    contact = (
      await q(
        "insert into public.contacts (user_id, full_name, phone_e164, phone_verified_at, status) values ($1,'Pat',$2, now(),'patient') returning id",
        [PATIENT, PATIENT_PHONE],
      )
    ).rows[0].id;
    const pkg = (await q("insert into public.packages (name, duration_days) values ('P', 30) returning id")).rows[0].id;
    await q(
      `insert into public.service_periods (contact_id, package_id, starts_at, ends_at, status, advisor_staff_id)
       values ($1,$2, now(), now() + interval '30 days', 'active', $3)`,
      [contact, pkg, EMP_OTHER],
    );
  });

  afterAll(async () => {
    await db?.close();
  });

  it("stores an incoming message, matches the verified phone and is idempotent", async () => {
    const r = await ingest(advisorNumber, "447700900123@s.whatsapp.net", PATIENT_PHONE, "IN-1", false, "Hello");
    expect(r.status).toBe("inserted");
    expect(r.contact_id).toBe(contact);
    const again = await ingest(advisorNumber, "447700900123@s.whatsapp.net", PATIENT_PHONE, "IN-1", false, "Hello");
    expect(again.status).toBe("duplicate");
    const chat = (await q("select * from public.wa_chats where id = $1", [r.chat_id])).rows[0];
    expect(chat.match_method).toBe("verified_phone");
    expect(chat.unread_count).toBe(1);
    const c = (await q("select last_message_at from public.contacts where id = $1", [contact])).rows[0];
    expect(c.last_message_at).not.toBeNull();
  });

  it("never matches an unverified or anonymized phone, or a hidden id without a phone", async () => {
    await q("insert into public.contacts (full_name, phone_e164) values ('Unverified', '+905551112233')");
    const a = await ingest(generalNumber, "905551112233@s.whatsapp.net", "+905551112233", "IN-2", false, "Merhaba");
    expect(a.contact_id).toBeNull();
    const b = await ingest(generalNumber, "12345@lid", null, "IN-3", false, "Hi");
    expect(b.contact_id).toBeNull();
    await q(
      "insert into public.contacts (full_name, phone_e164, phone_verified_at, anonymized_at) values (null, '+905559998877', now(), now())",
    );
    const c = await ingest(generalNumber, "905559998877@s.whatsapp.net", "+905559998877", "IN-4", false, "x");
    expect(c.contact_id).toBeNull();
  });

  it("stores messages written on our phone as outgoing, without unread", async () => {
    const r = await ingest(advisorNumber, "447700900123@s.whatsapp.net", PATIENT_PHONE, "OUT-PHONE-1", true, "Reply from phone");
    expect(r.status).toBe("inserted");
    const m = (await q("select direction, source, status from public.wa_messages where wa_message_id = 'OUT-PHONE-1'")).rows[0];
    expect(m).toEqual({ direction: "out", source: "phone", status: "sent" });
    const chat = (await q("select unread_count from public.wa_chats where id = $1", [r.chat_id])).rows[0];
    expect(chat.unread_count).toBe(1);
  });

  it("limits visibility: admin all, owner own number, advisor own patient, everyone the general number, patient nothing", async () => {
    const count = (who: string) =>
      db.as(who, async () => Number((await q("select count(*) from public.wa_chats")).rows[0].count));
    const numbers = (who: string) =>
      db.as(who, async () => Number((await q("select count(*) from public.wa_numbers")).rows[0].count));
    expect(await count(ADMIN)).toBe(4);
    expect(await count(EMP_OWNER)).toBe(4); // own number (1) + general (3)
    expect(await count(EMP_OTHER)).toBe(4); // advises the patient (1) + general (3)
    expect(await count(EMP_NONE)).toBe(3); // general only
    expect(await count(PATIENT)).toBe(0);
    expect(await count("anon").catch(() => 0)).toBe(0);
    expect(await numbers(EMP_NONE)).toBe(1);
    expect(await numbers(PATIENT)).toBe(0);
  });

  it("never exposes sessions or QR codes to the panel", async () => {
    await q("insert into public.wa_sessions (number_id, key, value) values ($1,'creds','secret')", [advisorNumber]);
    const code = await db.as(ADMIN, () => db.errorCode(() => q("select * from public.wa_sessions")));
    expect(code).toBe("42501");
    const qr = await db.as(ADMIN, () => db.errorCode(() => q("select qr_code from public.wa_numbers")));
    expect(qr).toBe("42501");
    await q("update public.wa_numbers set qr_code = 'QR' where id = $1", [advisorNumber]);
    const viaFn = await db.as(ADMIN, async () => (await q("select * from public.wa_number_qr($1)", [advisorNumber])).rows);
    expect(viaFn[0].qr_code).toBe("QR");
    const empFn = await db.as(EMP_OWNER, async () => (await q("select * from public.wa_number_qr($1)", [advisorNumber])).rows);
    expect(empFn).toHaveLength(0);
  });

  it("queues a reply only for a visible chat and blocks direct writes", async () => {
    const chatId = (
      await q("select id from public.wa_chats where number_id = $1 and remote_jid = '447700900123@s.whatsapp.net'", [advisorNumber])
    ).rows[0].id;
    const id = await db.as(EMP_OWNER, async () => (await q("select public.wa_enqueue_message($1,' Merhaba ') as id", [chatId])).rows[0].id);
    expect(id).toBeTruthy();
    const denied = await db.as(EMP_NONE, () => db.errorCode(() => q("select public.wa_enqueue_message($1,'x')", [chatId])));
    expect(denied).toBe("42501");
    const empty = await db.as(EMP_OWNER, () => db.errorCode(() => q("select public.wa_enqueue_message($1,'   ')", [chatId])));
    expect(empty).toBe("22023");
    const direct = await db.as(ADMIN, () =>
      db.errorCode(() =>
        q("insert into public.wa_messages (chat_id, number_id, direction, source, status) values ($1,$2,'out','panel','queued')", [
          chatId,
          advisorNumber,
        ]),
      ),
    );
    expect(direct).toBe("42501");
  });

  it("claims, sends, deduplicates the echo, tracks receipts and closes the first-message queue", async () => {
    const chatId = (
      await q("select id from public.wa_chats where number_id = $1 and remote_jid = '447700900123@s.whatsapp.net'", [advisorNumber])
    ).rows[0].id;
    await db.client.query("set role authenticated");
    await q("select set_config('request.jwt.claim.sub', $1, false)", [EMP_OWNER]);
    await q("select public.wa_enqueue_message($1,'Kalıcı mesaj')", [chatId]);
    await db.client.query("reset role");
    await q("select set_config('request.jwt.claim.sub', '', false)");

    const claimed = (await q("select * from public.wa_claim_outbound($1, 10)", [advisorNumber])).rows;
    expect(claimed).toHaveLength(1);
    expect(claimed[0].remote_jid).toBe("447700900123@s.whatsapp.net");
    expect(claimed[0].wa_message_id).toMatch(/^3EB0[0-9A-F]{16}$/);
    // A second claim gets nothing: the message is already 'sending'.
    expect((await q("select * from public.wa_claim_outbound($1, 10)", [advisorNumber])).rows).toHaveLength(0);

    await q("select public.wa_mark_outbound($1, true)", [claimed[0].id]);
    const echo = await ingest(advisorNumber, "447700900123@s.whatsapp.net", PATIENT_PHONE, claimed[0].wa_message_id, true, "Kalıcı mesaj");
    expect(echo.status).toBe("duplicate");

    await q("select public.wa_update_status($1,$2,'read')", [advisorNumber, claimed[0].wa_message_id]);
    await q("select public.wa_update_status($1,$2,'delivered')", [advisorNumber, claimed[0].wa_message_id]);
    const m = (await q("select status from public.wa_messages where id = $1", [claimed[0].id])).rows[0];
    expect(m.status).toBe("read");

    const sp = (await q("select first_message_sent_at from public.service_periods where contact_id = $1", [contact])).rows[0];
    expect(sp.first_message_sent_at).not.toBeNull();
  });

  it("marks a message stuck in sending as failed instead of sending it twice", async () => {
    const chatId = (await q("select id from public.wa_chats where number_id = $1 limit 1", [generalNumber])).rows[0].id;
    const id = (
      await q(
        `insert into public.wa_messages (chat_id, number_id, direction, source, body, status, created_at)
         values ($1,$2,'out','panel','x','sending', now() - interval '10 minutes') returning id`,
        [chatId, generalNumber],
      )
    ).rows[0].id;
    await q("select * from public.wa_claim_outbound($1)", [generalNumber]);
    const m = (await q("select status, error from public.wa_messages where id = $1", [id])).rows[0];
    expect(m).toEqual({ status: "failed", error: "interrupted" });
  });

  it("lets only one gateway hold a number", async () => {
    const take = async (owner: string) =>
      (await q("select public.wa_acquire_lease($1,$2,60) as ok", [advisorNumber, owner])).rows[0].ok;
    expect(await take("vps")).toBe(true);
    expect(await take("office")).toBe(false);
    expect(await take("vps")).toBe(true);
    await q("select public.wa_release_lease($1,'vps')", [advisorNumber]);
    expect(await take("office")).toBe(true);
  });

  it("lets only admins add numbers and change their state, with an audit row", async () => {
    const denied = await db.as(EMP_OWNER, () => db.errorCode(() => q("select public.wa_create_number('x', null, false)")));
    expect(denied).toBe("42501");
    await db.as(ADMIN, async () => {
      const id = (await q("select public.wa_create_number('Yeni', $1, false) as id", [EMP_NONE])).rows[0].id;
      await q("select public.wa_set_desired_state($1, 'connected')", [id]);
      const n = (await q("select desired_state from public.wa_numbers where id = $1", [id])).rows[0];
      expect(n.desired_state).toBe("connected");
      const audit = (await q("select action from public.wa_audit where number_id = $1 order by id", [id])).rows;
      expect(audit.map((a) => a.action)).toEqual(["number_created", "number_connected"]);
      const second = await db.errorCode(() => q("select public.wa_create_number('İkinci genel', null, true)"));
      expect(second).toBe("23505");
    });
  });
});
