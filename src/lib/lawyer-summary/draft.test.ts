import { describe, expect, it } from "vitest";
import {
  BODY_MAX,
  SYSTEM_PROMPT,
  TRANSCRIPT_MAX,
  buildHeader,
  buildUserMessage,
  composeBody,
  readDraft,
  validateBody,
  validateTranscript,
} from "./draft";

const chat = "[01.12.2026 10:00] Patient: I had a hair transplant in Istanbul and the clinic stopped answering.";

describe("validateTranscript", () => {
  it("rejects missing, empty and too short text", () => {
    expect(validateTranscript(null).ok).toBe(false);
    expect(validateTranscript("   ").ok).toBe(false);
    expect(validateTranscript("hello").ok).toBe(false);
  });
  it("rejects text over the limit", () => {
    const r = validateTranscript("a".repeat(TRANSCRIPT_MAX + 1));
    expect(r.ok).toBe(false);
  });
  it("normalizes line endings and strips control characters", () => {
    const r = validateTranscript(`  ${chat}\r\nline two\u0007\u0000  `);
    expect(r).toEqual({ ok: true, value: `${chat}\nline two` });
  });
});

describe("validateBody", () => {
  it("trims and accepts normal text", () => {
    expect(validateBody("  Olayın özeti\r\nmetin ")).toEqual({ ok: true, value: "Olayın özeti\nmetin" });
  });
  it("rejects empty and too long text", () => {
    expect(validateBody("").ok).toBe(false);
    expect(validateBody(undefined).ok).toBe(false);
    expect(validateBody("x".repeat(BODY_MAX + 1)).ok).toBe(false);
  });
});

describe("prompt", () => {
  it("wraps the chat as data and never includes identity fields", () => {
    const msg = buildUserMessage(chat, { packageName: "Standart" });
    expect(msg).toContain("<sohbet>\n" + chat + "\n</sohbet>");
    expect(msg).toContain("Paket: Standart");
  });
  it("asks for the fixed sections and forbids legal opinions", () => {
    for (const h of ["Olayın özeti", "Kronoloji", "Hastanın talebi", "Sohbette sözü geçen belgeler", "Eksik bilgiler ve avukata sorular"]) {
      expect(SYSTEM_PROMPT).toContain(h);
    }
    expect(SYSTEM_PROMPT).toContain("Hukuki değerlendirme");
  });
});

describe("buildHeader", () => {
  it("writes the card's identity details in Turkish dates", () => {
    const h = buildHeader({
      fullName: "Jane Doe",
      country: "GB",
      packageName: "Standart",
      startsAt: "2026-12-01T09:00:00Z",
      endsAt: "2027-01-01T09:00:00Z",
    });
    expect(h).toBe("Hasta: Jane Doe\nÜlke: GB\nPaket: Standart\nHizmet dönemi: 1 Aralık 2026 – 1 Ocak 2027");
  });
  it("falls back for missing values", () => {
    const h = buildHeader({ fullName: null, country: null, packageName: null, startsAt: "2026-12-01T09:00:00Z", endsAt: "2026-12-02T09:00:00Z" });
    expect(h).toContain("Hasta: İsimsiz");
    expect(h).toContain("Ülke: -");
  });
});

describe("readDraft", () => {
  it("joins text blocks and skips thinking", () => {
    const r = readDraft({
      stop_reason: "end_turn",
      content: [{ type: "thinking" }, { type: "text", text: "Olayın özeti\n" }, { type: "text", text: "Metin." }],
    });
    expect(r).toEqual({ ok: true, text: "Olayın özeti\nMetin." });
  });
  it("turns refusal, truncation and empty answers into Turkish errors", () => {
    expect(readDraft({ stop_reason: "refusal", content: [] })).toMatchObject({ ok: false });
    expect(readDraft({ stop_reason: "max_tokens", content: [{ type: "text", text: "x" }] })).toMatchObject({ ok: false });
    expect(readDraft({ stop_reason: "end_turn", content: [{ type: "text", text: "  " }] })).toMatchObject({ ok: false });
  });
});

describe("composeBody", () => {
  it("puts the header first and keeps the database limit", () => {
    expect(composeBody("H", "D")).toBe("H\n\nD");
    expect(composeBody("H", "x".repeat(BODY_MAX)).length).toBe(BODY_MAX);
  });
});
