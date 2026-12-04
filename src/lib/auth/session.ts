import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { LOGIN_PATH, ONBOARDING_PATH, withNext } from "@/lib/auth/routes";
import { getSupabaseEnv } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/supabase/types";

/**
 * Server-side identity. Every check here verifies the session with Supabase
 * Auth (`getClaims` validates the JWT signature and expiry), so a user id
 * never comes from the client. React's `cache` dedupes calls within one
 * render; Server Actions and Route Handlers call through each time.
 */

export type SessionUser = {
  id: string;
  email: string | null;
  /** Sign-in methods linked to the account, e.g. ["email", "github"]. */
  providers: string[];
  /** Provider handles, only used to suggest a username. Never for authorization. */
  handleHint: string | null;
};

export type ProfileSummary = Pick<
  Profile,
  "username" | "display_name" | "avatar_url" | "timezone" | "onboarded_at"
>;

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  if (!getSupabaseEnv()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  const providers = claims.app_metadata?.providers;
  const meta = claims.user_metadata ?? {};
  const handle = [meta.user_name, meta.preferred_username].find(
    (value): value is string => typeof value === "string" && value.length > 0,
  );

  return {
    id: claims.sub,
    email: typeof claims.email === "string" && claims.email ? claims.email : null,
    providers: Array.isArray(providers) ? providers.filter((p) => typeof p === "string") : [],
    handleHint: handle ?? null,
  };
});

/** The signed-in user, or a redirect to /login that returns to `next`. */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(next ? withNext(LOGIN_PATH, next) : LOGIN_PATH);
  return user;
}

export const getProfile = cache(async (userId: string): Promise<ProfileSummary | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("username, display_name, avatar_url, timezone, onboarded_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  return data;
});

export function isOnboarded(profile: ProfileSummary | null): profile is ProfileSummary & {
  username: string;
  onboarded_at: string;
} {
  return Boolean(profile?.username && profile.onboarded_at);
}

/** A signed-in user with a finished profile; otherwise /login or /onboarding. */
export async function requireOnboardedUser(next?: string) {
  const user = await requireUser(next);
  const profile = await getProfile(user.id);
  if (!isOnboarded(profile)) redirect(ONBOARDING_PATH);
  return { user, profile };
}
