import { describe, expect, it } from "vitest";
import {
  chatTitle,
  formatMessageTime,
  isNumberOffline,
  mediaKind,
  messageStatusLabel,
  numberStatusLabel,
  validateReply,
} from "./inbox";

describe("WhatsApp inbox helpers", () => {
  it("titles a chat by patient, then profile name, then phone", () => {
    expect(chatTitle({ contactName: "Ayşe", pushName: "A", phone: "+44" })).toBe("Ayşe");
    expect(chatTitle({ contactName: "  ", pushName: "Aysha", phone: "+44" })).toBe("Aysha");
    expect(chatTitle({ contactName: null, pushName: null, phone: "+447700900123" })).toBe("+447700900123");
    expect(chatTitle({ contactName: null, pushName: null, phone: null })).toBe("Gizli numara");
  });

  it("labels statuses in Turkish", () => {
    expect(messageStatusLabel("read")).toBe("Okundu");
    expect(messageStatusLabel("received")).toBe("");
    expect(messageStatusLabel("nonsense")).toBe("");
    expect(numberStatusLabel("qr_pending")).toBe("QR bekleniyor");
  });

  it("warns when a number is not connected or silent for over 2 minutes", () => {
    const now = Date.parse("2026-12-05T10:00:00Z");
    expect(isNumberOffline({ status: "connected", lastSeenAt: "2026-12-05T09:59:00Z" }, now)).toBe(false);
    expect(isNumberOffline({ status: "connected", lastSeenAt: "2026-12-05T09:57:00Z" }, now)).toBe(true);
    expect(isNumberOffline({ status: "connected", lastSeenAt: null }, now)).toBe(true);
    expect(isNumberOffline({ status: "qr_pending", lastSeenAt: "2026-12-05T09:59:59Z" }, now)).toBe(true);
  });

  it("validates replies", () => {
    expect(validateReply("  Merhaba ")).toEqual({ ok: true, body: "Merhaba" });
    expect(validateReply("   ").ok).toBe(false);
    expect(validateReply(null).ok).toBe(false);
    expect(validateReply("x".repeat(4097)).ok).toBe(false);
  });

  it("picks how to show media", () => {
    expect(mediaKind("image/jpeg")).toBe("image");
    expect(mediaKind("audio/ogg; codecs=opus")).toBe("audio");
    expect(mediaKind("video/mp4")).toBe("video");
    expect(mediaKind("application/pdf")).toBe("file");
    expect(mediaKind(null)).toBeNull();
  });

  it("formats times in Istanbul", () => {
    const now = Date.parse("2026-12-05T10:00:00Z");
    expect(formatMessageTime("2026-12-05T08:30:00Z", now)).toBe("11:30");
    expect(formatMessageTime("2026-12-04T08:30:00Z", now)).toBe("04.12.2026 11:30");
    expect(formatMessageTime(null, now)).toBe("");
  });
});
