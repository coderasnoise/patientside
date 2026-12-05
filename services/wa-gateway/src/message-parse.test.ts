import { describe, expect, it } from "vitest";
import { chatIdentity, isPersonalChat, messageDate, parseContent, phoneFromJid } from "./message-parse.js";
import { mediaPath } from "./media.js";

describe("jids", () => {
  it("reads the phone of a phone jid only", () => {
    expect(phoneFromJid("447700900123@s.whatsapp.net")).toBe("+447700900123");
    expect(phoneFromJid("447700900123:12@s.whatsapp.net")).toBe("+447700900123");
    expect(phoneFromJid("123456789@lid")).toBeNull();
    expect(phoneFromJid(null)).toBeNull();
  });

  it("keeps only one-to-one chats", () => {
    expect(isPersonalChat("447700900123@s.whatsapp.net")).toBe(true);
    expect(isPersonalChat("123@lid")).toBe(true);
    expect(isPersonalChat("1203630@g.us")).toBe(false);
    expect(isPersonalChat("status@broadcast")).toBe(false);
    expect(isPersonalChat("1203@newsletter")).toBe(false);
  });

  it("prefers the phone jid for a hidden id when WhatsApp gives it", async () => {
    const none = async () => null;
    expect(await chatIdentity({ remoteJid: "447700900123@s.whatsapp.net" }, none)).toEqual({
      remoteJid: "447700900123@s.whatsapp.net",
      remotePhone: "+447700900123",
    });
    expect(await chatIdentity({ remoteJid: "999@lid", remoteJidAlt: "447700900123@s.whatsapp.net" }, none)).toEqual({
      remoteJid: "447700900123@s.whatsapp.net",
      remotePhone: "+447700900123",
    });
    expect(await chatIdentity({ remoteJid: "999@lid" }, async () => "905551112233@s.whatsapp.net")).toEqual({
      remoteJid: "905551112233@s.whatsapp.net",
      remotePhone: "+905551112233",
    });
    expect(await chatIdentity({ remoteJid: "999@lid" }, none)).toEqual({ remoteJid: "999@lid", remotePhone: null });
    expect(await chatIdentity({ remoteJid: "1@g.us" }, none)).toBeNull();
  });
});

describe("parseContent", () => {
  it("reads text and media, skips reactions and protocol messages", () => {
    expect(parseContent({ conversation: "Merhaba" })).toEqual({ body: "Merhaba", media: null });
    expect(parseContent({ extendedTextMessage: { text: "link https://x" } })?.body).toBe("link https://x");
    const img = parseContent({ imageMessage: { mimetype: "image/jpeg", caption: "rapor", fileLength: 1234 } });
    expect(img).toEqual({ body: "rapor", media: { kind: "image", mime: "image/jpeg", fileName: null, size: 1234, caption: "rapor" } });
    const doc = parseContent({ documentMessage: { mimetype: "application/pdf", fileName: "tahlil.pdf" } });
    expect(doc?.media?.fileName).toBe("tahlil.pdf");
    expect(parseContent({ audioMessage: { mimetype: "audio/ogg; codecs=opus" } })?.media?.kind).toBe("audio");
    expect(parseContent({ reactionMessage: { text: "👍" } })).toBeNull();
    expect(parseContent({ protocolMessage: { type: 0 } })).toBeNull();
    expect(parseContent(null)).toBeNull();
  });

  it("unwraps ephemeral messages", () => {
    expect(parseContent({ ephemeralMessage: { message: { conversation: "gizli" } } })?.body).toBe("gizli");
  });
});

describe("helpers", () => {
  it("converts timestamps", () => {
    expect(messageDate(1700000000)?.toISOString()).toBe("2023-11-14T22:13:20.000Z");
    expect(messageDate(null)).toBeNull();
  });

  it("builds media paths from ids only", () => {
    expect(mediaPath("num-1", "3EB0/AB:C", "audio/ogg; codecs=opus", new Date("2026-12-05T00:00:00Z"))).toBe(
      "num-1/2026-12/3EB0_AB_C.ogg",
    );
    expect(mediaPath("n", "X", "application/x-unknown", new Date("2026-01-01T00:00:00Z"))).toBe("n/2026-01/X.bin");
  });
});
