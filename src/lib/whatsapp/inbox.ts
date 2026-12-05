// Pure helpers for the panel's WhatsApp inbox (no env access, no I/O).

export type WaMessageStatus = "received" | "queued" | "sending" | "sent" | "delivered" | "read" | "failed";
export type WaNumberStatus = "disconnected" | "connecting" | "qr_pending" | "connected" | "logged_out" | "banned";

export const MAX_REPLY_LENGTH = 4096;

/** A chat's heading: patient name, then the WhatsApp profile name, then the phone. Never empty. */
export function chatTitle(chat: {
  contactName: string | null;
  pushName: string | null;
  phone: string | null;
}): string {
  const pick = [chat.contactName, chat.pushName, chat.phone].map((v) => v?.trim()).find((v) => v);
  return pick ?? "Gizli numara";
}

const MESSAGE_STATUS: Record<WaMessageStatus, string> = {
  received: "",
  queued: "Sırada",
  sending: "Gönderiliyor",
  sent: "Gönderildi",
  delivered: "İletildi",
  read: "Okundu",
  failed: "Gönderilemedi",
};

export function messageStatusLabel(status: string): string {
  return MESSAGE_STATUS[status as WaMessageStatus] ?? "";
}

const NUMBER_STATUS: Record<WaNumberStatus, string> = {
  disconnected: "Bağlı değil",
  connecting: "Bağlanıyor",
  qr_pending: "QR bekleniyor",
  connected: "Bağlı",
  logged_out: "Çıkış yapıldı",
  banned: "Engellendi",
};

export function numberStatusLabel(status: string): string {
  return NUMBER_STATUS[status as WaNumberStatus] ?? status;
}

export function numberStatusTone(status: string): "green" | "amber" | "red" | "zinc" {
  if (status === "connected") return "green";
  if (status === "connecting" || status === "qr_pending") return "amber";
  if (status === "banned" || status === "logged_out") return "red";
  return "zinc";
}

/** Heartbeat older than 2 minutes, or not connected: the panel warns that messages may not arrive. */
export const OFFLINE_AFTER_MS = 2 * 60_000;

export function isNumberOffline(n: { status: string; lastSeenAt: string | null }, nowMs: number): boolean {
  if (n.status !== "connected") return true;
  if (!n.lastSeenAt) return true;
  const seen = Date.parse(n.lastSeenAt);
  return !Number.isFinite(seen) || nowMs - seen > OFFLINE_AFTER_MS;
}

/** Reply text as it will be sent, or an error in Turkish. */
export function validateReply(raw: unknown): { ok: true; body: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: "Mesaj boş olamaz." };
  const body = raw.trim();
  if (body.length === 0) return { ok: false, error: "Mesaj boş olamaz." };
  if (body.length > MAX_REPLY_LENGTH) return { ok: false, error: `Mesaj en fazla ${MAX_REPLY_LENGTH} karakter olabilir.` };
  return { ok: true, body };
}

/** Kind of media for rendering, from the MIME type. */
export function mediaKind(mime: string | null): "image" | "audio" | "video" | "file" | null {
  if (!mime) return null;
  const base = mime.split(";")[0].trim().toLowerCase();
  if (base === "image/webp" || base.startsWith("image/")) return "image";
  if (base.startsWith("audio/")) return "audio";
  if (base.startsWith("video/")) return "video";
  return "file";
}

const timeFmt = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric" });

/** "14:05" today (Istanbul), otherwise "04.12.2026 14:05". */
export function formatMessageTime(iso: string | null, nowMs: number): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const sameDay = dayFmt.format(d) === dayFmt.format(new Date(nowMs));
  return sameDay ? timeFmt.format(d) : `${dayFmt.format(d)} ${timeFmt.format(d)}`;
}
