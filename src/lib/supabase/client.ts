"use client";

import { createBrowserClient } from "@supabase/ssr";

import { requireSupabaseEnv } from "@/lib/env/public";
import type { Database } from "@/lib/supabase/types";

/**
 * Supabase client for Client Components. It reads the session from the same
 * cookies the server writes and is a singleton in the browser. Never use it
 * to decide who the user is on the server: that is `getCurrentUser()`.
 */
export function createClient() {
  const { url, anonKey } = requireSupabaseEnv();
  return createBrowserClient<Database>(url, anonKey);
}
