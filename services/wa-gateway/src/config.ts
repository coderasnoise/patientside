import { hostname } from "node:os";

export type Config = {
  supabaseUrl: string;
  serviceRoleKey: string;
  /** 32-byte key (64 hex characters) that encrypts the WhatsApp session in the database. */
  sessionKey: Buffer;
  /** Name of this gateway in the per-number lease (two gateways must never open the same number). */
  gatewayId: string;
  logLevel: string;
};

function required(env: NodeJS.ProcessEnv, name: string): string {
  const v = env[name]?.trim();
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const keyHex = required(env, "WA_SESSION_KEY");
  if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) {
    throw new Error("WA_SESSION_KEY must be 64 hex characters (openssl rand -hex 32)");
  }
  return {
    supabaseUrl: required(env, "SUPABASE_URL"),
    serviceRoleKey: required(env, "SUPABASE_SERVICE_ROLE_KEY"),
    sessionKey: Buffer.from(keyHex, "hex"),
    gatewayId: env.GATEWAY_ID?.trim() || hostname(),
    logLevel: env.LOG_LEVEL?.trim() || "info",
  };
}
