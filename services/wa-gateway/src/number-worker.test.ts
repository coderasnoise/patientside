import type { SupabaseClient } from "@supabase/supabase-js";
import pino from "pino";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Config } from "./config.js";
import { NumberWorker } from "./number-worker.js";
import type { Transport } from "./transport.js";

const cfg: Config = {
  supabaseUrl: "http://x",
  serviceRoleKey: "k",
  sessionKey: Buffer.alloc(32),
  gatewayId: "vps-1",
  logLevel: "silent",
};

function fakeDb() {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const db = {
    rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      return { data: fn === "wa_acquire_lease" ? true : null, error: null };
    }),
  } as unknown as SupabaseClient;
  return { db, calls };
}

describe("NumberWorker", () => {
  afterEach(() => vi.useRealTimers());

  it("releases the lease and stops renewing it when the connection fails to start", async () => {
    vi.useFakeTimers();
    const { db, calls } = fakeDb();
    const failing: Transport = {
      start: async () => {
        throw new Error("boom");
      },
      stop: async () => {},
      logout: async () => {},
      sendText: async () => {},
    };
    const worker = new NumberWorker(db, cfg, "n1", pino({ level: "silent" }), () => {}, () => failing);
    await expect(worker.start()).rejects.toThrow("boom");
    expect(calls.map((c) => c.fn)).toEqual(["wa_acquire_lease", "wa_release_lease"]);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(calls.filter((c) => c.fn === "wa_acquire_lease")).toHaveLength(1);
  });
});
