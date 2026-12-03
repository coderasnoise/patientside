import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSupabasePublicEnv } from "@/lib/env";

// NEXT_PUBLIC_SUPABASE_ANON_KEY holds the anon/publishable key (Supabase docs
// now call it the "publishable key"; we keep the ANON_KEY name).
export async function createClient() {
  // The Supabase client reads the clock (token expiry) and calls the network, so it
  // must only run at request time. With cacheComponents + partialPrefetching,
  // cookies() alone still lets the runtime-prefetch stage run it, which fails with
  // "encountered the unstable value Date.now()". connection() keeps it out of
  // prerendering and prefetches.
  await connection();
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabasePublicEnv();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // Safe to ignore when a proxy refreshes sessions.
        }
      },
    },
  });
}
