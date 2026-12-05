import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  jidDecode,
  makeCacheableSignalKeyStore,
  proto,
  type WASocket,
} from "baileys";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Logger } from "pino";
import { loadSupabaseAuthState } from "./auth-state.js";
import { chatIdentity, messageDate, parseContent } from "./message-parse.js";
import type { Transport, TransportEvents } from "./transport.js";

const MAX_BACKOFF_MS = 5 * 60_000;

function statusCodeOf(err: unknown): number | undefined {
  const e = err as { output?: { statusCode?: number } } | undefined;
  return e?.output?.statusCode;
}

/** One WhatsApp number as a linked device (QR), via Baileys. */
export class BaileysTransport implements Transport {
  private sock: WASocket | null = null;
  private stopped = true;
  private attempt = 0;
  private retryTimer: NodeJS.Timeout | null = null;
  private clearSession: (() => Promise<void>) | null = null;

  constructor(
    private readonly db: SupabaseClient,
    private readonly numberId: string,
    private readonly sessionKey: Buffer,
    private readonly log: Logger,
    private readonly events: TransportEvents,
  ) {}

  async start(): Promise<void> {
    this.stopped = false;
    await this.connect();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const sock = this.sock;
    this.sock = null;
    sock?.end(undefined);
  }

  async logout(): Promise<void> {
    this.stopped = true;
    try {
      await this.sock?.logout();
    } catch (err) {
      this.log.warn({ err }, "logout request failed; removing the session anyway");
    }
    this.sock = null;
    await this.clearSession?.();
  }

  async sendText(remoteJid: string, text: string, waMessageId: string): Promise<void> {
    if (!this.sock) throw new Error("not connected");
    await this.sock.sendMessage(remoteJid, { text }, { messageId: waMessageId });
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    const delay = Math.min(2_000 * 2 ** this.attempt, MAX_BACKOFF_MS);
    this.attempt += 1;
    this.log.info({ delay }, "reconnecting");
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect().catch((err) => {
        this.log.error({ err }, "connect failed");
        this.scheduleReconnect();
      });
    }, delay);
  }

  private async connect(): Promise<void> {
    if (this.stopped) return;
    const { state, saveCreds, clear } = await loadSupabaseAuthState(this.db, this.numberId, this.sessionKey);
    this.clearSession = clear;
    this.events.onState("connecting");

    // Baileys logs at 'warn' only: lower levels can contain message content (KVKK).
    const baileysLog = this.log.child({ lib: "baileys" }, { level: "warn" });
    const sock = makeWASocket({
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, baileysLog) },
      logger: baileysLog,
      browser: Browsers.ubuntu("Patientside"),
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      // Needed for retries of messages the other side could not decrypt: we only re-send our own outgoing text.
      getMessage: async () => undefined,
    });
    this.sock = sock;

    sock.ev.on("creds.update", () => {
      saveCreds().catch((err) => this.log.error({ err }, "saving credentials failed"));
    });

    sock.ev.on("connection.update", (u) => {
      if (sock !== this.sock) return;
      if (u.qr) this.events.onQr(u.qr);
      if (u.connection === "open") {
        this.attempt = 0;
        const user = jidDecode(sock.user?.id)?.user;
        this.events.onState("connected", { phone: user ? `+${user}` : null, error: null });
      }
      if (u.connection === "close") {
        const code = statusCodeOf(u.lastDisconnect?.error);
        this.sock = null;
        if (code === DisconnectReason.loggedOut) {
          // The phone removed this device (or WhatsApp did). The session is useless now.
          this.stopped = true;
          clear().catch((err) => this.log.error({ err }, "clearing session failed"));
          this.events.onState("logged_out", { error: "Telefondan çıkış yapıldı; yeniden QR okutun." });
          return;
        }
        if (code === DisconnectReason.forbidden) {
          this.stopped = true;
          this.events.onState("banned", { error: "WhatsApp bu numarayı engelledi (403)." });
          return;
        }
        if (!state.creds.registered && code !== DisconnectReason.restartRequired) {
          // The QR codes ran out without a scan: wait for the admin to press "Bağla" again.
          this.stopped = true;
          this.events.onState("disconnected", { error: "QR kodu okutulmadı, süresi doldu." });
          return;
        }
        this.events.onState("disconnected", { error: code ? `Bağlantı koptu (${code})` : "Bağlantı koptu" });
        if (code === DisconnectReason.restartRequired) this.attempt = 0;
        this.scheduleReconnect();
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify" && type !== "append") return;
      for (const m of messages) {
        try {
          if (!m.key.id || !m.message) continue;
          const id = await chatIdentity(m.key, (lid) => sock.signalRepository.lidMapping.getPNForLID(lid));
          if (!id) continue;
          const content = parseContent(m.message);
          if (!content) continue;
          await this.events.onMessage({
            remoteJid: id.remoteJid,
            remotePhone: id.remotePhone,
            pushName: m.key.fromMe ? null : (m.pushName ?? null),
            waMessageId: m.key.id,
            fromMe: Boolean(m.key.fromMe),
            body: content.body,
            timestamp: messageDate(m.messageTimestamp),
            media: content.media
              ? {
                  mime: content.media.mime,
                  fileName: content.media.fileName,
                  size: content.media.size,
                  download: () =>
                    downloadMediaMessage(m, "buffer", {}, { logger: baileysLog, reuploadRequest: sock.updateMediaMessage }),
                }
              : null,
          });
        } catch (err) {
          // Never log the content; the id is enough to find it.
          this.log.error({ err, waMessageId: m.key.id }, "storing a message failed");
        }
      }
    });

    sock.ev.on("messages.update", (updates) => {
      for (const { key, update } of updates) {
        if (!key.fromMe || !key.id || update.status == null) continue;
        const s = update.status;
        if (s === proto.WebMessageInfo.Status.DELIVERY_ACK) this.events.onReceipt({ waMessageId: key.id, status: "delivered" });
        if (s === proto.WebMessageInfo.Status.READ || s === proto.WebMessageInfo.Status.PLAYED) {
          this.events.onReceipt({ waMessageId: key.id, status: "read" });
        }
      }
    });
  }
}
