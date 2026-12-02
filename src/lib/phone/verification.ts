import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireEnv } from "@/lib/env";
import type { StartResult, VerifyResult } from "./verification-types";
import { getSender, type WhatsAppSender } from "@/lib/whatsapp/sender";

export const CODE_TTL_MS = 10 * 60 * 1000;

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

export type { StartResult, VerifyResult };

/**
 * Storage seam. Rate limiting, invalidation of earlier codes, attempt counting
 * and contact linking all happen atomically inside Postgres
 * (public.start_phone_code / public.verify_phone_code, service_role only).
 */
export interface PhoneCodeStore {
  start(args: {
    userId: string;
    phone: string;
    codeHash: string;
    expiresAt: string;
  }): Promise<StartResult>;
  verify(args: { userId: string; phone: string; codeHash: string }): Promise<VerifyResult>;
  /** Invalidates a code that could not be delivered. */
  invalidate(id: string, nowIso: string): Promise<void>;
  /** Phone of the user's latest unconsumed code (it may be expired), if any. */
  pendingPhone(userId: string): Promise<string | null>;
}

type AdminClient = ReturnType<typeof createAdminClient>;

const START_STATUSES = ["sent", "rate_limited"];
const VERIFY_STATUSES = ["ok", "no_code", "expired", "locked", "phone_in_use", "wrong"];

export function supabaseStore(client: AdminClient): PhoneCodeStore {
  return {
    async start({ userId, phone, codeHash, expiresAt }) {
      const { data, error } = await client.rpc("start_phone_code", {
        p_user_id: userId,
        p_phone: phone,
        p_code_hash: codeHash,
        p_expires_at: expiresAt,
      });
      const r = data as { status?: string } | null;
      if (error || !r || !START_STATUSES.includes(r.status ?? "")) {
        throw new Error("Could not start phone verification");
      }
      return r as StartResult;
    },
    async verify({ userId, phone, codeHash }) {
      const { data, error } = await client.rpc("verify_phone_code", {
        p_user_id: userId,
        p_phone: phone,
        p_code_hash: codeHash,
      });
      const r = data as { status?: string } | null;
      if (error || !r || !VERIFY_STATUSES.includes(r.status ?? "")) {
        throw new Error("Could not verify phone code");
      }
      return r as VerifyResult;
    },
    async invalidate(id, nowIso) {
      const { error } = await client
        .from("phone_verifications")
        .update({ consumed_at: nowIso })
        .eq("id", id)
        .is("consumed_at", null);
      if (error) throw new Error("Could not invalidate code");
    },
    async pendingPhone(userId) {
      const { data, error } = await client
        .from("phone_verifications")
        .select("phone_e164")
        .eq("user_id", userId)
        .is("consumed_at", null)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw new Error("Could not read phone verifications");
      return (data?.[0]?.phone_e164 as string | undefined) ?? null;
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
  // NOTE: we deliberately do NOT check whether this number belongs to another
  // user: that would reveal who owns a number. Conflicts surface at verify time.
  const code = (deps.generate ?? generateCode)();
  const result = await deps.store.start({
    userId,
    phone: phoneE164,
    codeHash: hashCode(code, deps.secret),
    expiresAt: new Date(nowMs + CODE_TTL_MS).toISOString(),
  });
  if (result.status === "rate_limited") throw new RateLimitError(result.retry_after_seconds);
  try {
    await deps.sender.sendVerificationCode(phoneE164, code);
  } catch (e) {
    // The code was never delivered: do not leave it usable.
    await deps.store.invalidate(result.id, new Date(nowMs).toISOString());
    throw e;
  }
}

export async function verifyPhoneCodeWith(
  deps: { store: PhoneCodeStore; secret: string },
  userId: string,
  phoneE164: string,
  code: string,
): Promise<VerifyResult> {
  return deps.store.verify({ userId, phone: phoneE164, codeHash: hashCode(code, deps.secret) });
}

/** Production entry points. Env is read here, at call time. */
export async function requestPhoneCode(userId: string, phoneE164: string): Promise<void> {
  const secret = requireEnv("OTP_HMAC_SECRET", process.env.OTP_HMAC_SECRET);
  await requestPhoneCodeWith(
    { store: supabaseStore(createAdminClient()), sender: getSender(), secret },
    userId,
    phoneE164,
  );
}

export async function verifyPhoneCode(
  userId: string,
  phoneE164: string,
  code: string,
): Promise<VerifyResult> {
  const secret = requireEnv("OTP_HMAC_SECRET", process.env.OTP_HMAC_SECRET);
  return verifyPhoneCodeWith({ store: supabaseStore(createAdminClient()), secret }, userId, phoneE164, code);
}

export async function getPendingPhone(userId: string): Promise<string | null> {
  return supabaseStore(createAdminClient()).pendingPhone(userId);
}
