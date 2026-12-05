import {
  getContentType,
  isJidBroadcast,
  isJidGroup,
  isJidNewsletter,
  isJidStatusBroadcast,
  isLidUser,
  isPnUser,
  jidDecode,
  jidNormalizedUser,
  normalizeMessageContent,
  type WAMessage,
  type proto,
} from "baileys";

/** "+447700900123" for a phone jid like "447700900123@s.whatsapp.net" (device suffix ignored), else null. */
export function phoneFromJid(jid: string | null | undefined): string | null {
  if (!jid || !isPnUser(jid)) return null;
  const user = jidDecode(jid)?.user;
  return user && /^[1-9][0-9]{6,14}$/.test(user) ? `+${user}` : null;
}

/** Only one-to-one chats with people: no groups, broadcasts, status updates or channels. */
export function isPersonalChat(jid: string | null | undefined): jid is string {
  if (!jid) return false;
  if (isJidGroup(jid) || isJidBroadcast(jid) || isJidStatusBroadcast(jid) || isJidNewsletter(jid)) return false;
  return Boolean(isPnUser(jid) || isLidUser(jid));
}

export type MediaInfo = { kind: "image" | "video" | "audio" | "document" | "sticker"; mime: string; fileName: string | null; size: number | null; caption: string | null };

export type ParsedContent = { body: string | null; media: MediaInfo | null };

function size(v: number | Long | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : Number(v.toString());
  return Number.isFinite(n) ? n : null;
}
type Long = { toString(): string };

/**
 * Text and media of a message, or null when it is not something a person reads in a chat
 * (reactions, edits, deletions, protocol and system messages): those are skipped in this first slice.
 */
export function parseContent(message: proto.IMessage | null | undefined): ParsedContent | null {
  const content = normalizeMessageContent(message);
  if (!content) return null;
  const type = getContentType(content);
  switch (type) {
    case "conversation":
      return content.conversation ? { body: content.conversation, media: null } : null;
    case "extendedTextMessage":
      return content.extendedTextMessage?.text ? { body: content.extendedTextMessage.text, media: null } : null;
    case "imageMessage": {
      const m = content.imageMessage!;
      return { body: m.caption ?? null, media: { kind: "image", mime: m.mimetype ?? "image/jpeg", fileName: null, size: size(m.fileLength), caption: m.caption ?? null } };
    }
    case "videoMessage": {
      const m = content.videoMessage!;
      return { body: m.caption ?? null, media: { kind: "video", mime: m.mimetype ?? "video/mp4", fileName: null, size: size(m.fileLength), caption: m.caption ?? null } };
    }
    case "audioMessage": {
      const m = content.audioMessage!;
      return { body: null, media: { kind: "audio", mime: m.mimetype ?? "audio/ogg", fileName: null, size: size(m.fileLength), caption: null } };
    }
    case "documentMessage": {
      const m = content.documentMessage!;
      return { body: m.caption ?? null, media: { kind: "document", mime: m.mimetype ?? "application/octet-stream", fileName: m.fileName ?? null, size: size(m.fileLength), caption: m.caption ?? null } };
    }
    case "documentWithCaptionMessage":
      return parseContent(content.documentWithCaptionMessage?.message);
    case "stickerMessage": {
      const m = content.stickerMessage!;
      return { body: null, media: { kind: "sticker", mime: m.mimetype ?? "image/webp", fileName: null, size: size(m.fileLength), caption: null } };
    }
    case "locationMessage": {
      const m = content.locationMessage!;
      return { body: `[Konum] ${m.degreesLatitude ?? "?"}, ${m.degreesLongitude ?? "?"}`, media: null };
    }
    case "contactMessage":
      return { body: `[Kişi kartı] ${content.contactMessage?.displayName ?? ""}`.trim(), media: null };
    default:
      return null;
  }
}

export type ChatIdentity = { remoteJid: string; remotePhone: string | null };

/**
 * Picks the chat id for a message key. WhatsApp may address the same person by phone jid or by a hidden id (LID);
 * when it tells us the phone (remoteJidAlt, or our LID->phone map) the phone jid wins, so one person stays one chat.
 */
export async function chatIdentity(
  key: WAMessage["key"],
  lidToPhoneJid: (lid: string) => Promise<string | null>,
): Promise<ChatIdentity | null> {
  const raw = key.remoteJid;
  if (!isPersonalChat(raw)) return null;
  const primary = jidNormalizedUser(raw);
  if (isPnUser(primary)) return { remoteJid: primary, remotePhone: phoneFromJid(primary) };
  const alt = key.remoteJidAlt ? jidNormalizedUser(key.remoteJidAlt) : null;
  const pn = alt && isPnUser(alt) ? alt : await lidToPhoneJid(primary).then((j) => (j ? jidNormalizedUser(j) : null)).catch(() => null);
  if (pn && isPnUser(pn)) return { remoteJid: pn, remotePhone: phoneFromJid(pn) };
  return { remoteJid: primary, remotePhone: null };
}

/** WhatsApp message timestamp (seconds) to a Date. */
export function messageDate(ts: WAMessage["messageTimestamp"]): Date | null {
  if (ts === null || ts === undefined) return null;
  const n = typeof ts === "number" ? ts : Number(ts.toString());
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000) : null;
}
