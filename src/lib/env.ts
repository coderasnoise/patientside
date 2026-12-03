export type EnvSource = Record<string, string | undefined>;

export class MissingEnvError extends Error {
  readonly variable: string;
  constructor(variable: string) {
    super(`missing env: ${variable}`);
    this.name = "MissingEnvError";
    this.variable = variable;
  }
}

export function requireEnv(name: string, value: string | undefined): string {
  if (value === undefined || value.trim() === "") {
    throw new MissingEnvError(name);
  }
  return value;
}

// NEXT_PUBLIC_* variables must be referenced statically (process.env.NAME) so
// Next.js can inline them into the browser bundle. Nothing is read at module
// load time; values are read only when this function is called.
export function getSupabasePublicEnv(
  source: EnvSource = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },
): { url: string; anonKey: string } {
  return {
    url: requireEnv("NEXT_PUBLIC_SUPABASE_URL", source.NEXT_PUBLIC_SUPABASE_URL),
    anonKey: requireEnv(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      source.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
  };
}

// Server only. Called solely from src/lib/supabase/admin.ts.
export function getServiceRoleKey(
  source: EnvSource = { SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY },
): string {
  return requireEnv("SUPABASE_SERVICE_ROLE_KEY", source.SUPABASE_SERVICE_ROLE_KEY);
}

export type IyzicoEnv = { apiKey: string; secretKey: string; baseUrl: string };

// Sandbox is the safe default; production sets IYZICO_BASE_URL=https://api.iyzipay.com.
export const IYZICO_SANDBOX_BASE_URL = "https://sandbox-api.iyzipay.com";

// Server only. Read lazily (never at module load or build time).
export function getIyzicoEnv(
  source: EnvSource = {
    IYZICO_API_KEY: process.env.IYZICO_API_KEY,
    IYZICO_SECRET_KEY: process.env.IYZICO_SECRET_KEY,
    IYZICO_BASE_URL: process.env.IYZICO_BASE_URL,
  },
): IyzicoEnv {
  const base = source.IYZICO_BASE_URL?.trim() || IYZICO_SANDBOX_BASE_URL;
  return {
    apiKey: requireEnv("IYZICO_API_KEY", source.IYZICO_API_KEY),
    secretKey: requireEnv("IYZICO_SECRET_KEY", source.IYZICO_SECRET_KEY),
    baseUrl: base.replace(/\/+$/, ""),
  };
}

// Fixed public origin used to build the iyzico callbackUrl (never the Origin/Host header).
export function getSiteUrl(
  source: EnvSource = { NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL },
): string {
  return requireEnv("NEXT_PUBLIC_SITE_URL", source.NEXT_PUBLIC_SITE_URL).trim().replace(/\/+$/, "");
}
