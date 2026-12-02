export function getSupabaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    ""
  );
}

/**
 * Resolves the public client key for Supabase Auth and browser/SSR clients.
 * Prefers the new Supabase publishable key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
 * / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` / `SUPABASE_PUBLISHABLE_KEY`)
 * and falls back to the legacy anon key if present.
 */
export function getSupabasePublishableKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY?.trim() ||
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    ""
  );
}

/** @deprecated Use getSupabasePublishableKey */
export function getSupabaseAnonKey(): string {
  return getSupabasePublishableKey();
}

/** Public publishable/anon key only — the secret/service-role key must never be used as an auth apikey. */
export function getSupabaseAuthApiKey(): string {
  return getSupabasePublishableKey();
}

/**
 * Resolves the server-only privileged Supabase key.
 * Prefers `SUPABASE_SECRET_KEY` (`sb_secret_...`) and falls back to legacy `SUPABASE_SERVICE_ROLE_KEY`.
 */
export function getSupabaseSecretKey(): string {
  return (
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    ""
  );
}
