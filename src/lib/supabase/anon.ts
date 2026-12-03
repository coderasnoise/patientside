import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv } from "@/lib/env";

// Cookie-free client with the public anon key. It reads exactly what an anonymous visitor may read
// (RLS applies), so it is safe inside `'use cache'` scopes, which must not touch cookies or headers.
// Never use it for anything that depends on the signed-in user.
export function createAnonClient() {
  const { url, anonKey } = getSupabasePublicEnv();
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
