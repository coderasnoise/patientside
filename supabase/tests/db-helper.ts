import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

const root = join(process.cwd(), "supabase");

export const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function withDatabase(url: string, db: string): string {
  const u = new URL(url);
  u.pathname = `/${db}`;
  return u.toString();
}

export type TestDb = {
  client: Client;
  /** Connection string of the throwaway database (for extra connections). */
  url: string;
  /** Run fn in a transaction as the given role/user; always rolled back. */
  as<T>(who: string | "anon" | "service_role" | "postgres", fn: () => Promise<T>): Promise<T>;
  /** Run a query expecting a Postgres error; returns the error code. */
  errorCode(fn: () => Promise<unknown>): Promise<string | undefined>;
  close(): Promise<void>;
};

export async function createTestDb(): Promise<TestDb> {
  const base = testDatabaseUrl!;
  const name = `test_${randomBytes(6).toString("hex")}`;
  const admin = new Client({ connectionString: base });
  await admin.connect();
  await admin.query(`create database ${name}`);

  const client = new Client({ connectionString: withDatabase(base, name) });
  await client.connect();
  try {
    // bootstrap.sql creates cluster-wide roles. Test files run in parallel, so on a
    // fresh cluster they would race on those creates; serialize with an advisory lock
    // held on the shared base database.
    await admin.query("select pg_advisory_lock(hashtext('patientside_test_bootstrap'))");
    try {
      await client.query(readFileSync(join(root, "tests/bootstrap.sql"), "utf8"));
    } finally {
      await admin.query("select pg_advisory_unlock(hashtext('patientside_test_bootstrap'))");
    }
    const dir = join(root, "migrations");
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      await client.query(readFileSync(join(dir, f), "utf8"));
    }
  } catch (e) {
    await client.end();
    await admin.query(`drop database ${name} with (force)`);
    await admin.end();
    throw e;
  }

  return {
    client,
    url: withDatabase(base, name),
    async as(who, fn) {
      await client.query("begin");
      try {
        if (who === "anon" || who === "service_role") {
          await client.query(`set local role ${who}`);
        } else if (who !== "postgres") {
          await client.query("set local role authenticated");
          await client.query("select set_config('request.jwt.claim.sub', $1, true)", [who]);
        }
        return await fn();
      } finally {
        await client.query("rollback");
      }
    },
    async errorCode(fn) {
      await client.query("savepoint s");
      try {
        await fn();
        await client.query("release savepoint s");
        return undefined;
      } catch (e) {
        await client.query("rollback to savepoint s");
        return (e as { code?: string }).code;
      }
    },
    async close() {
      await client.end();
      await admin.query(`drop database ${name} with (force)`);
      await admin.end();
    },
  };
}
