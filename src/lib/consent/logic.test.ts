import { describe, expect, it } from "vitest";
import { buildConsentRows, CONSENT_FRESH_MS, isConsentFresh, validateConsentForm } from "./logic";
import { writeConsents, type ConsentDb } from "./store";
import { CONSENT_TEXT_VERSION } from "./texts";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("validateConsentForm", () => {
  it("rejects when the required box is missing", () => {
    const r = validateConsentForm(form({ payment_followup: "on", service_messages: "on" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.no_refund_immediate_start).toMatch(/non-refundable/);
  });
  it("rejects an empty form and a non-'on' value", () => {
    expect(validateConsentForm(form({})).ok).toBe(false);
    expect(validateConsentForm(form({ no_refund_immediate_start: "true" })).ok).toBe(false);
  });
  it("accepts with only the required box and records optional ones as false", () => {
    const r = validateConsentForm(form({ no_refund_immediate_start: "on" }));
    expect(r).toEqual({
      ok: true,
      consents: { no_refund_immediate_start: true, payment_followup: false, service_messages: false },
    });
  });
  it("reads optional boxes when checked", () => {
    const r = validateConsentForm(
      form({ no_refund_immediate_start: "on", payment_followup: "on", service_messages: "on" }),
    );
    expect(r.ok && r.consents.payment_followup && r.consents.service_messages).toBe(true);
  });
});

describe("buildConsentRows", () => {
  it("builds one row per checkbox with version, package and currency", () => {
    const rows = buildConsentRows({
      userId: "u",
      contactId: "c",
      packageId: "p",
      currency: "GBP",
      consents: { no_refund_immediate_start: true, payment_followup: false, service_messages: true },
    });
    expect(rows.map((r) => [r.kind, r.granted])).toEqual([
      ["no_refund_immediate_start", true],
      ["payment_followup", false],
      ["service_messages", true],
    ]);
    for (const r of rows) {
      expect(r).toMatchObject({ user_id: "u", contact_id: "c", package_id: "p", currency: "GBP", text_version: CONSENT_TEXT_VERSION });
    }
  });
});

describe("isConsentFresh", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  it("is false without a record or with garbage", () => {
    expect(isConsentFresh(null, now)).toBe(false);
    expect(isConsentFresh(undefined, now)).toBe(false);
    expect(isConsentFresh("nope", now)).toBe(false);
  });
  it("is true within 30 minutes, false after", () => {
    expect(isConsentFresh(new Date(now - 60_000).toISOString(), now)).toBe(true);
    expect(isConsentFresh(new Date(now - CONSENT_FRESH_MS).toISOString(), now)).toBe(true);
    expect(isConsentFresh(new Date(now - CONSENT_FRESH_MS - 1).toISOString(), now)).toBe(false);
  });
  it("is false for timestamps in the future", () => {
    expect(isConsentFresh(new Date(now + 60_000).toISOString(), now)).toBe(false);
  });
});

describe("writeConsents", () => {
  const args = {
    userId: "u",
    contactId: "c",
    packageId: "p",
    currency: "EUR",
    consents: { no_refund_immediate_start: true, payment_followup: true, service_messages: false },
    nowIso: "2026-12-03T12:00:00.000Z",
  };
  function fake(failOn?: string) {
    const calls: { table: string; op: string; payload: unknown; eq?: [string, string] }[] = [];
    const db: ConsentDb = {
      from: (table) => ({
        insert: async (payload) => {
          calls.push({ table, op: "insert", payload });
          return { error: failOn === table ? new Error("x") : null };
        },
        update: (payload) => ({
          eq: async (c, v) => {
            calls.push({ table, op: "update", payload, eq: [c, v] });
            return { error: failOn === "contacts" ? new Error("x") : null };
          },
        }),
      }),
    };
    return { db, calls };
  }
  it("inserts three rows then updates the contact", async () => {
    const { db, calls } = fake();
    await writeConsents(db, args);
    expect(calls[0].table).toBe("consent_records");
    expect(calls[0].payload).toHaveLength(3);
    expect(calls[1]).toMatchObject({
      table: "contacts",
      op: "update",
      eq: ["id", "c"],
      payload: { payment_followup_consent: true, service_messages_consent: false, consent_recorded_at: args.nowIso },
    });
  });
  it("does not touch the contact when the insert fails", async () => {
    const { db, calls } = fake("consent_records");
    await expect(writeConsents(db, args)).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });
  it("throws when the contact update fails", async () => {
    await expect(writeConsents(fake("contacts").db, args)).rejects.toThrow();
  });
});
