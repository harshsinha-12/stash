"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { saveOwnProfile } from "@/lib/auth/profile";
import { HOME_PATH, LOGIN_PATH } from "@/lib/auth/routes";
import { getCurrentUser } from "@/lib/auth/session";
import { fieldErrorsFrom, timeZoneSchema, usernameSchema } from "@/lib/auth/validation";
import { canonicalTimeZone } from "@/lib/time-zones";

export type OnboardingState =
  | { status: "idle" }
  | {
      status: "error";
      message?: string;
      fieldErrors?: { username?: string; timezone?: string };
      /** The username that was submitted, so its error clears once edited. */
      username?: string;
    };

const schema = z.object({ username: usernameSchema, timezone: timeZoneSchema });

export async function completeOnboarding(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const user = await getCurrentUser();
  if (!user) redirect(`${LOGIN_PATH}?error=session_expired`);

  const raw = {
    username: String(formData.get("username") ?? ""),
    timezone: canonicalTimeZone(String(formData.get("timezone") ?? "")),
  };
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      status: "error",
      fieldErrors: fieldErrorsFrom(parsed.error),
      username: raw.username.toLowerCase(),
    };
  }

  const result = await saveOwnProfile(user.id, {
    username: parsed.data.username,
    timezone: parsed.data.timezone,
    onboarded_at: new Date().toISOString(),
  });
  if (!result.ok) {
    return {
      status: "error",
      message: result.message,
      fieldErrors: result.fieldErrors,
      username: parsed.data.username,
    };
  }

  redirect(HOME_PATH);
}
