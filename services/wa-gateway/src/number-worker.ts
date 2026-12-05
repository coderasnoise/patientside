import type { SupabaseClient } from "@supabase/supabase-js";
import type { Logger } from "pino";
import { BaileysTransport } from "./baileys-transport.js";
import type { Config } from "./config.js";
import { MAX_MEDIA_BYTES, mediaPath } from "./media.js";
import type { IncomingMessage, NumberState, Transport, TransportEvents } from "./transport.js";

export type TransportFactory = (
  db: SupabaseClient,
  numberId: string,
  sessionKey: Buffer,
  log: Logger,
  events: TransportEvents,
) => Transport;

const baileys: TransportFactory = (db, numberId, key, log, events) => new BaileysTransport(db, numberId, key, log, events);

const LEASE_SECONDS = 60;
const HEARTBEAT_MS = 20_000;
// Stop before the lease can lapse: another gateway may take the number once lease_until has passed.
const LEASE_SAFETY_MS = 10_000;
const SEND_GAP_MS = 1_200;
// A state after which this worker is done until an admin acts in the panel (supervisor drops the worker).
const FINAL_STATES: NumberState[] = ["logged_out", "banned"];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs one WhatsApp number: lease, connection, storing messages, sending the panel's queue. */
export class NumberWorker {
  private transport: Transport | null = null;
  private heartbeat: NodeJS.Timeout | null = null;
  private connected = false;
  private draining = false;
  private drainAgain = false;
  private leaseHeldUntil = 0;
  done = false;

  constructor(
    private readonly db: SupabaseClient,
    private readonly cfg: Config,
    readonly numberId: string,
    private readonly log: Logger,
    private readonly onDone: (numberId: string) => void,
    private readonly makeTransport: TransportFactory = baileys,
  ) {}

  /** false when another gateway holds this number. */
  async start(): Promise<boolean> {
    if (!(await this.renewLease())) {
      this.log.warn("number is held by another gateway; not starting");
      return false;
    }
    this.transport = this.makeTransport(this.db, this.numberId, this.cfg.sessionKey, this.log, {
      onQr: (qr) => void this.update({ qr_code: qr, qr_updated_at: new Date().toISOString(), status: "qr_pending" }),
      onState: (state, info) => void this.handleState(state, info),
      onMessage: (msg) => this.ingest(msg),
      onReceipt: (r) => void this.rpc("wa_update_status", { p_number_id: this.numberId, p_wa_message_id: r.waMessageId, p_status: r.status }),
    });
    this.heartbeat = setInterval(() => void this.tick(), HEARTBEAT_MS);
    try {
      await this.transport.start();
    } catch (err) {
      // Never leave a heartbeat renewing the lease of a number nobody runs: release it for other gateways.
      await this.stop();
      throw err;
    }
    return true;
  }

  async stop(opts: { logout?: boolean } = {}): Promise<void> {
    this.done = true;
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    this.connected = false;
    if (opts.logout) await this.transport?.logout();
    else await this.transport?.stop();
    this.transport = null;
    await this.rpc("wa_release_lease", { p_number_id: this.numberId, p_owner: this.cfg.gatewayId });
  }

  /** Something may be waiting in the queue: send it. Safe to call often. */
  poke(): void {
    void this.drainOutbox();
  }

  private async tick(): Promise<void> {
    if (!(await this.renewLease())) {
      this.log.error("lost the lease to another gateway; closing the connection");
      await this.stop();
      this.onDone(this.numberId);
      return;
    }
    if (this.connected) await this.update({ last_seen_at: new Date().toISOString() });
  }

  private async renewLease(): Promise<boolean> {
    const { data, error } = await this.db.rpc("wa_acquire_lease", {
      p_number_id: this.numberId,
      p_owner: this.cfg.gatewayId,
      p_seconds: LEASE_SECONDS,
    });
    if (error) {
      this.log.error({ err: error.message }, "lease check failed");
      // Ride out a short database outage, but only while the lease we last confirmed is still valid.
      return Date.now() < this.leaseHeldUntil - LEASE_SAFETY_MS;
    }
    if (data === true) this.leaseHeldUntil = Date.now() + LEASE_SECONDS * 1000;
    return data === true;
  }

  private async handleState(state: NumberState, info?: { phone?: string | null; error?: string | null }) {
    this.connected = state === "connected";
    const patch: Record<string, unknown> = { status: state };
    if (info && "error" in info) patch.last_error = info.error ?? null;
    if (state === "connected") {
      patch.qr_code = null;
      patch.qr_updated_at = null;
      patch.last_seen_at = new Date().toISOString();
      if (info?.phone) patch.phone_e164 = info.phone;
    }
    const isFinal = FINAL_STATES.includes(state) || (state === "disconnected" && info?.error?.startsWith("QR"));
    if (isFinal) {
      patch.desired_state = "disconnected";
      patch.qr_code = null;
    }
    await this.update(patch);
    if (state === "connected") this.poke();
    if (isFinal) {
      await this.stop();
      this.onDone(this.numberId);
    }
  }

  private async ingest(msg: IncomingMessage): Promise<void> {
    let path: string | null = null;
    let body = msg.body;
    if (msg.media) {
      if (msg.media.size !== null && msg.media.size > MAX_MEDIA_BYTES) {
        body = [body, "[Dosya 25 MB'tan büyük, telefonda açın]"].filter(Boolean).join("\n");
      } else {
        try {
          const buf = await msg.media.download();
          path = mediaPath(this.numberId, msg.waMessageId, msg.media.mime, msg.timestamp ?? new Date());
          const { error } = await this.db.storage
            .from("wa-media")
            .upload(path, buf, { contentType: msg.media.mime, upsert: true });
          if (error) throw new Error(error.message);
        } catch (err) {
          this.log.error({ err, waMessageId: msg.waMessageId }, "media download/upload failed");
          path = null;
          body = [body, "[Dosya alınamadı, telefonda açın]"].filter(Boolean).join("\n");
        }
      }
    }
    const { error } = await this.db.rpc("wa_ingest_message", {
      p_number_id: this.numberId,
      p_remote_jid: msg.remoteJid,
      p_remote_phone: msg.remotePhone,
      p_push_name: msg.pushName,
      p_wa_message_id: msg.waMessageId,
      p_from_me: msg.fromMe,
      p_body: body,
      p_media_path: path,
      p_media_mime: msg.media?.mime ?? null,
      p_media_size: msg.media?.size ?? null,
      p_media_name: msg.media?.fileName ?? null,
      p_wa_timestamp: msg.timestamp?.toISOString() ?? null,
    });
    if (error) throw new Error(`wa_ingest_message failed: ${error.message}`);
  }

  private async drainOutbox(): Promise<void> {
    if (this.draining) {
      this.drainAgain = true;
      return;
    }
    this.draining = true;
    try {
      do {
        this.drainAgain = false;
        while (this.connected && this.transport && !this.done) {
          const { data, error } = await this.db.rpc("wa_claim_outbound", { p_number_id: this.numberId, p_limit: 5 });
          if (error) throw new Error(`wa_claim_outbound failed: ${error.message}`);
          const rows = (data ?? []) as { id: string; remote_jid: string; body: string | null; wa_message_id: string }[];
          if (rows.length === 0) break;
          for (const row of rows) {
            try {
              if (!row.body) throw new Error("empty message");
              await this.transport.sendText(row.remote_jid, row.body, row.wa_message_id);
              await this.rpc("wa_mark_outbound", { p_message_id: row.id, p_ok: true });
            } catch (err) {
              const reason = err instanceof Error ? err.message : String(err);
              this.log.error({ messageId: row.id, reason }, "send failed");
              await this.rpc("wa_mark_outbound", { p_message_id: row.id, p_ok: false, p_error: reason });
            }
            await sleep(SEND_GAP_MS);
          }
        }
      } while (this.drainAgain);
    } catch (err) {
      this.log.error({ err }, "outbox failed");
    } finally {
      this.draining = false;
    }
  }

  private async update(patch: Record<string, unknown>): Promise<void> {
    const { error } = await this.db.from("wa_numbers").update(patch).eq("id", this.numberId);
    if (error) this.log.error({ err: error.message }, "updating number failed");
  }

  private async rpc(fn: string, args: Record<string, unknown>): Promise<void> {
    const { error } = await this.db.rpc(fn, args);
    if (error) this.log.error({ fn, err: error.message }, "rpc failed");
  }
}
