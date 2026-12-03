import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "../../../supabase/types/database.types";

/**
 * Service-role Supabase client for background work only (the enrichment
 * worker). It bypasses RLS, so never use it to serve a person's request
 * directly, and never import it from client code. Signed-in requests use the
 * cookie-aware server client instead.
 */
export function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    throw new Error(
      "The enrichment worker needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see .env.example).",
    );
  }
  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
