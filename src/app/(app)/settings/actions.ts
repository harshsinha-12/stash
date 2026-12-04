"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { saveOwnProfile } from "@/lib/auth/profile";
import { LOGIN_PATH } from "@/lib/auth/routes";
import { getCurrentUser } from "@/lib/auth/session";
import { timeZoneSchema, usernameSchema } from "@/lib/auth/validation";
import { canonicalTimeZone } from "@/lib/time-zones";

export type SettingsFieldState =
  | { status: "idle" }
  | { status: "saved"; value: string; at: number }
  | { status: "error"; message: string; value: string };

async function requireSessionUser() {
  const user = await getCurrentUser();
  if (!user) redirect(`${LOGIN_PATH}?error=session_expired`);
  return user;
}

export async function updateUsername(
  _prev: SettingsFieldState,
  formData: FormData,
): Promise<SettingsFieldState> {
  const user = await requireSessionUser();
  const raw = String(formData.get("username") ?? "");
  const parsed = usernameSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "That username isn't valid.",
      value: raw.toLowerCase(),
    };
  }

  const result = await saveOwnProfile(user.id, { username: parsed.data });
  if (!result.ok) {
    return {
      status: "error",
      message: result.fieldErrors.username ?? result.message ?? "We couldn't save that.",
      value: parsed.data,
    };
  }
  revalidatePath("/", "layout");
  return { status: "saved", value: parsed.data, at: Date.now() };
}

export async function updateTimeZone(
  _prev: SettingsFieldState,
  formData: FormData,
): Promise<SettingsFieldState> {
  const user = await requireSessionUser();
  const raw = canonicalTimeZone(String(formData.get("timezone") ?? ""));
  const parsed = timeZoneSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Choose a time zone from the list.", value: raw };
  }

  const result = await saveOwnProfile(user.id, { timezone: parsed.data });
  if (!result.ok) {
    return {
      status: "error",
      message: result.fieldErrors.timezone ?? result.message ?? "We couldn't save that.",
      value: parsed.data,
    };
  }
  revalidatePath("/settings");
  return { status: "saved", value: parsed.data, at: Date.now() };
}
