import { createClient } from "@supabase/supabase-js";
import pino from "pino";
import { loadConfig } from "./config.js";
import { NumberWorker } from "./number-worker.js";

const cfg = loadConfig();
const log = pino({ level: cfg.logLevel, base: { gateway: cfg.gatewayId } });
const db = createClient(cfg.supabaseUrl, cfg.serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const RECONCILE_MS = 15_000;
const POKE_MS = 10_000;
const workers = new Map<string, NumberWorker>();
let reconciling = false;
let shuttingDown = false;

type NumberRow = { id: string; desired_state: string; status: string };

/** Starts a worker for every number that should be connected, stops the others. */
async function reconcile(): Promise<void> {
  if (reconciling || shuttingDown) return;
  reconciling = true;
  try {
    const { data, error } = await db.from("wa_numbers").select("id, desired_state, status");
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as NumberRow[];
    const byId = new Map(rows.map((r) => [r.id, r]));

    for (const [id, worker] of workers) {
      const row = byId.get(id);
      if (!row || row.desired_state !== "connected") {
        workers.delete(id);
        // 'logged_out' set by an admin: unlink the device from the phone as well.
        await worker.stop({ logout: row?.status === "logged_out" });
        log.info({ numberId: id }, "number stopped");
      }
    }
    for (const row of rows) {
      if (row.desired_state !== "connected" || workers.has(row.id)) continue;
      const worker = new NumberWorker(db, cfg, row.id, log.child({ numberId: row.id }), (id) => workers.delete(id));
      workers.set(row.id, worker);
      const started = await worker.start().catch((err) => {
        log.error({ err, numberId: row.id }, "starting number failed");
        return false;
      });
      if (!started) workers.delete(row.id);
      else log.info({ numberId: row.id }, "number started");
    }
  } catch (err) {
    log.error({ err }, "reconcile failed");
  } finally {
    reconciling = false;
  }
}

function listen(): void {
  db.channel("wa-gateway")
    .on("postgres_changes", { event: "*", schema: "public", table: "wa_numbers" }, () => void reconcile())
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "wa_messages", filter: "status=eq.queued" }, (p) => {
      const numberId = (p.new as { number_id?: string }).number_id;
      if (numberId) workers.get(numberId)?.poke();
    })
    .subscribe((status) => log.info({ status }, "realtime"));
}

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info({ signal }, "shutting down");
  await Promise.allSettled([...workers.values()].map((w) => w.stop()));
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (err) => log.error({ err }, "unhandled rejection"));

log.info("wa-gateway starting");
listen();
await reconcile();
setInterval(() => void reconcile(), RECONCILE_MS);
// Realtime can miss events (reconnects); a slow poll makes sure nothing waits in the queue for long.
setInterval(() => workers.forEach((w) => w.poke()), POKE_MS);
