// The one seam between the gateway and a WhatsApp provider. Today: Baileys (linked device, QR).
// Later: the official Cloud API. The database, the panel and number-worker.ts only see these types.

export type NumberState = "connecting" | "qr_pending" | "connected" | "disconnected" | "logged_out" | "banned";

export type IncomingMedia = {
  mime: string;
  fileName: string | null;
  size: number | null;
  download(): Promise<Buffer>;
};

export type IncomingMessage = {
  /** Stable id of the other side: a phone jid when known, else the hidden (LID) jid. */
  remoteJid: string;
  /** E.164 phone of the other side, or null when WhatsApp hides it. */
  remotePhone: string | null;
  pushName: string | null;
  waMessageId: string;
  /** true: written on our own phone (or echoed back from our own send). */
  fromMe: boolean;
  body: string | null;
  media: IncomingMedia | null;
  timestamp: Date | null;
};

export type Receipt = { waMessageId: string; status: "delivered" | "read" };

export type TransportEvents = {
  onQr(qr: string): void;
  onState(state: NumberState, info?: { phone?: string | null; error?: string | null }): void;
  onMessage(msg: IncomingMessage): Promise<void>;
  onReceipt(receipt: Receipt): void;
};

export interface Transport {
  start(): Promise<void>;
  /** Close the connection but keep the session (reconnects without a QR). */
  stop(): Promise<void>;
  /** Unlink this device from the phone and forget the session. */
  logout(): Promise<void>;
  sendText(remoteJid: string, text: string, waMessageId: string): Promise<void>;
}
