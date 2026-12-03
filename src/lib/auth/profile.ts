import "server-only";

import { profileErrorFields } from "@/lib/auth/messages";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";

type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];

export type ProfileSaveResult =
  | { ok: true }
  | { ok: false; fieldErrors: { username?: string; timezone?: string }; message?: string };

/**
 * Writes the signed-in user's own profile row. `userId` must come from
 * `getCurrentUser()`; RLS (`auth.uid() = user_id`) enforces it regardless.
 * The signup trigger creates the row, so this is normally an update.
 */
export async function saveOwnProfile(
  userId: string,
  patch: Pick<ProfileUpdate, "username" | "timezone" | "onboarded_at">,
): Promise<ProfileSaveResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update(patch)
    .eq("user_id", userId)
    .select("user_id")
    .maybeSingle();

  if (!error && data) return { ok: true };

  if (!error && !data) {
    // No row yet (the signup trigger should have made one): create it.
    const { error: insertError } = await supabase
      .from("profiles")
      .insert({ user_id: userId, ...patch });
    if (!insertError) return { ok: true };
    return toFailure(insertError);
  }

  return toFailure(error);
}

function toFailure(error: { code?: string; message?: string } | null): ProfileSaveResult {
  const fields = profileErrorFields(error);
  if (fields.form) {
    console.error("[profile] save failed", { code: error?.code, message: error?.message });
  }
  const { form, ...fieldErrors } = fields;
  return { ok: false, fieldErrors, message: form };
}
