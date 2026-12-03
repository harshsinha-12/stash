import "server-only";

import { createClient } from "@supabase/supabase-js";

import { requireServiceRoleEnv } from "@/lib/env/server";

import type { Database } from "./types";

/**
 * Service-role client: bypasses Row Level Security and has no user session.
 * Use it only for work that acts for no particular user (enrichment workers,
 * cron). Anything a signed-in user triggers goes through `./server` instead,
 * so their own RLS policies apply. Unused as of Stage 1b.
 */
export function createAdminClient() {
  const { url, serviceRoleKey } = requireServiceRoleEnv();
  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
