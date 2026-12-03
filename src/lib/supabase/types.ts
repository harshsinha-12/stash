/**
 * Database types. The single source is `supabase/types/database.types.ts`,
 * generated from the local database: run `npm run db:types` after changing a
 * migration (CI fails when the file is stale).
 */
import type { Database } from "../../../supabase/types/database.types";

export type { Database };

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

/** Result of `public.username_status()`. */
export type UsernameStatus = "available" | "current" | "taken" | "reserved" | "invalid";
