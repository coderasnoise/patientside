import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireEnv } from "@/lib/env";
import { getSender, type WhatsAppSender } from "@/lib/whatsapp/sender";

export const CODE_TTL_MS = 10 * 60 * 1000;
export const MIN_SEND_INTERVAL_S = 60;
export const MAX_SENDS_PER_HOUR = 5;
const HOUR_MS = 60 * 60 * 1000;

export class RateLimitError extends Error {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super(`Too many codes requested. Retry in ${retryAfterSeconds}s.`);
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** 6 digits, uniformly random, leading zeros kept. */
export function generateCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashCode(code: string, secret: string): string {
  return createHmac("sha256", secret).update(code).digest("hex");
}

export type RateDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/** Pure: decides from the send times (ms since epoch) of one user. */
export function decideRateLimit(sentAtMs: number[], nowMs: number): RateDecision {
  const inHour = sentAtMs.filter((t) => nowMs - t < HOUR_MS).sort((a, b) => b - a);
  let wait = 0;
  if (inHour.length > 0) {
    wait = Math.max(wait, inHour[0] + MIN_SEND_INTERVAL_S * 1000 - nowMs);
  }
  if (inHour.length >= MAX_SENDS_PER_HOUR) {
    // Allowed again once the oldest of the window's newest N-1 sends ages out.
    const pivot = inHour[MAX_SENDS_PER_HOUR - 1];
    wait = Math.max(wait, pivot + HOUR_MS - nowMs);
  }
  return wait > 0 ? { allowed: false, retryAfterSeconds: Math.ceil(wait / 1000) } : { allowed: true };
}

/** Storage seam so the logic can be tested with a fake. */
export interface PhoneCodeStore {
  /** created_at (ms) of this user's codes from `sinceMs` onwards. */
  listSendTimes(userId: string, sinceMs: number): Promise<number[]>;
  /** Marks all unconsumed codes of the user as consumed (invalidated). */
  invalidateUnconsumed(userId: string, nowIso: string): Promise<void>;
  insert(row: {
    user_id: string;
    phone_e164: string;
    code_hash: string;
    expires_at: string;
  }): Promise<void>;
}

// Minimal structural type of the admin client used below.
type AdminClient = ReturnType<typeof createAdminClient>;

export function supabaseStore(client: AdminClient): PhoneCodeStore {
  return {
    async listSendTimes(userId, sinceMs) {
      const { data, error } = await client
        .from("phone_verifications")
        .select("created_at")
        .eq("user_id", userId)
        .gte("created_at", new Date(sinceMs).toISOString());
      if (error) throw new Error("Could not read phone verifications");
      return (data ?? []).map((r) => Date.parse(r.created_at as string));
    },
    async invalidateUnconsumed(userId, nowIso) {
      const { error } = await client
        .from("phone_verifications")
        .update({ consumed_at: nowIso })
        .eq("user_id", userId)
        .is("consumed_at", null);
      if (error) throw new Error("Could not invalidate earlier codes");
    },
    async insert(row) {
      const { error } = await client.from("phone_verifications").insert(row);
      if (error) throw new Error("Could not store phone verification");
    },
  };
}

export type RequestDeps = {
  store: PhoneCodeStore;
  sender: WhatsAppSender;
  secret: string;
  now?: () => number;
  generate?: () => string;
};

export async function requestPhoneCodeWith(
  deps: RequestDeps,
  userId: string,
  phoneE164: string,
): Promise<void> {
  const nowMs = (deps.now ?? Date.now)();
  const sends = await deps.store.listSendTimes(userId, nowMs - HOUR_MS);
  const decision = decideRateLimit(sends, nowMs);
  if (!decision.allowed) throw new RateLimitError(decision.retryAfterSeconds);

  // NOTE: we deliberately do NOT check whether this number is already a
  // verified contact of a different user: that would reveal who owns a number.
  // Conflicts are resolved at verification time (task 2.4).
  const code = (deps.generate ?? generateCode)();
  const nowIso = new Date(nowMs).toISOString();
  await deps.store.invalidateUnconsumed(userId, nowIso);
  await deps.store.insert({
    user_id: userId,
    phone_e164: phoneE164,
    code_hash: hashCode(code, deps.secret),
    expires_at: new Date(nowMs + CODE_TTL_MS).toISOString(),
  });
  try {
    await deps.sender.sendVerificationCode(phoneE164, code);
  } catch (e) {
    // The code was never delivered: do not leave it usable.
    await deps.store.invalidateUnconsumed(userId, nowIso);
    throw e;
  }
}

/** Production entry point. Env is read here, at call time. */
export async function requestPhoneCode(userId: string, phoneE164: string): Promise<void> {
  const secret = requireEnv("OTP_HMAC_SECRET", process.env.OTP_HMAC_SECRET);
  await requestPhoneCodeWith(
    { store: supabaseStore(createAdminClient()), sender: getSender(), secret },
    userId,
    phoneE164,
  );
}
