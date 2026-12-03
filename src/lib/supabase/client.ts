import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicEnv } from "@/lib/env";

// NEXT_PUBLIC_SUPABASE_ANON_KEY holds the anon/publishable key (Supabase docs
// now call it the "publishable key"; we keep the ANON_KEY name).
export function createClient() {
  const { url, anonKey } = getSupabasePublicEnv();
  return createBrowserClient(url, anonKey);
}
