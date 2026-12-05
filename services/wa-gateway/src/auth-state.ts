import {
  BufferJSON,
  initAuthCreds,
  proto,
  type AuthenticationCreds,
  type AuthenticationState,
  type SignalDataTypeMap,
} from "baileys";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decrypt, encrypt } from "./crypto.js";

const CHUNK = 200;

/**
 * Baileys auth state kept in public.wa_sessions (one row per key, values AES-GCM encrypted with WA_SESSION_KEY).
 * The session survives container rebuilds and can move to another server; the key never leaves the gateway.
 */
export async function loadSupabaseAuthState(
  db: SupabaseClient,
  numberId: string,
  key: Buffer,
): Promise<{ state: AuthenticationState; saveCreds: () => Promise<void>; clear: () => Promise<void> }> {
  const aad = (k: string) => `${numberId}:${k}`;

  const readMany = async (keys: string[]): Promise<Map<string, unknown>> => {
    const out = new Map<string, unknown>();
    for (let i = 0; i < keys.length; i += CHUNK) {
      const part = keys.slice(i, i + CHUNK);
      const { data, error } = await db.from("wa_sessions").select("key, value").eq("number_id", numberId).in("key", part);
      if (error) throw new Error(`wa_sessions read failed: ${error.message}`);
      for (const row of data ?? []) {
        out.set(row.key, JSON.parse(decrypt(key, row.value, aad(row.key)), BufferJSON.reviver));
      }
    }
    return out;
  };

  const writeMany = async (rows: { key: string; value: unknown }[]) => {
    for (let i = 0; i < rows.length; i += CHUNK) {
      const part = rows.slice(i, i + CHUNK).map((r) => ({
        number_id: numberId,
        key: r.key,
        value: encrypt(key, JSON.stringify(r.value, BufferJSON.replacer), aad(r.key)),
        updated_at: new Date().toISOString(),
      }));
      const { error } = await db.from("wa_sessions").upsert(part, { onConflict: "number_id,key" });
      if (error) throw new Error(`wa_sessions write failed: ${error.message}`);
    }
  };

  const removeMany = async (keys: string[]) => {
    for (let i = 0; i < keys.length; i += CHUNK) {
      const { error } = await db.from("wa_sessions").delete().eq("number_id", numberId).in("key", keys.slice(i, i + CHUNK));
      if (error) throw new Error(`wa_sessions delete failed: ${error.message}`);
    }
  };

  const creds = ((await readMany(["creds"])).get("creds") as AuthenticationCreds | undefined) ?? initAuthCreds();

  const state: AuthenticationState = {
    creds,
    keys: {
      get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
        const found = await readMany(ids.map((id) => `${type}-${id}`));
        const data: { [id: string]: SignalDataTypeMap[T] } = {};
        for (const id of ids) {
          let value = found.get(`${type}-${id}`);
          if (value && type === "app-state-sync-key") {
            value = proto.Message.AppStateSyncKeyData.fromObject(value as object);
          }
          if (value) data[id] = value as SignalDataTypeMap[T];
        }
        return data;
      },
      set: async (data) => {
        const writes: { key: string; value: unknown }[] = [];
        const deletes: string[] = [];
        for (const category of Object.keys(data) as (keyof SignalDataTypeMap)[]) {
          for (const [id, value] of Object.entries(data[category] ?? {})) {
            const k = `${category}-${id}`;
            if (value) writes.push({ key: k, value });
            else deletes.push(k);
          }
        }
        await Promise.all([writeMany(writes), removeMany(deletes)]);
      },
    },
  };

  return {
    state,
    saveCreds: () => writeMany([{ key: "creds", value: state.creds }]),
    clear: async () => {
      const { error } = await db.from("wa_sessions").delete().eq("number_id", numberId);
      if (error) throw new Error(`wa_sessions clear failed: ${error.message}`);
    },
  };
}
