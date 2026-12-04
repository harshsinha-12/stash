import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { signOut } from "@/app/(auth)/actions";
import { AuthFrame } from "@/components/auth/auth-frame";
import { Eyebrow, textLinkClassName } from "@/components/auth/auth-parts";
import { OnboardingForm } from "@/components/profile/onboarding-form";
import { HOME_PATH, ONBOARDING_PATH } from "@/lib/auth/routes";
import { getProfile, isOnboarded, requireUser } from "@/lib/auth/session";
import { suggestUsername } from "@/lib/auth/validation";
import { DEFAULT_TIME_ZONE, listTimeZones } from "@/lib/time-zones";

export const metadata: Metadata = { title: "Welcome" };

/** First sign-in: choose a username and confirm the time zone. */
export default async function OnboardingPage() {
  const user = await requireUser(ONBOARDING_PATH);
  const profile = await getProfile(user.id);
  if (isOnboarded(profile)) redirect(HOME_PATH);

  const suggestion =
    profile?.username ?? (suggestUsername(user.handleHint) || suggestUsername(user.email));
  const savedTimeZone = profile?.timezone ?? DEFAULT_TIME_ZONE;

  return (
    <AuthFrame homeHref={ONBOARDING_PATH}>
      <Eyebrow>Welcome to Stash</Eyebrow>
      <header className="mt-5 mb-8">
        <h1 className="text-2xl font-semibold tracking-[-0.03em]">Make it yours</h1>
        <p className="mt-2 text-base text-muted-foreground">
          Pick a username and confirm your time zone. You can change both later in Settings.
        </p>
      </header>

      <OnboardingForm
        suggestion={suggestion}
        timeZones={listTimeZones([savedTimeZone])}
        defaultTimeZone={savedTimeZone}
        // A fresh profile still has the database default (UTC): use the browser's zone.
        preferDetectedTimeZone={savedTimeZone === DEFAULT_TIME_ZONE}
      />

      <form action={signOut} className="mt-8 text-sm text-muted-foreground">
        {user.email ? (
          <>
            Signed in as{" "}
            <span className="[overflow-wrap:anywhere] text-foreground">{user.email}</span>.{" "}
          </>
        ) : null}
        Not you?{" "}
        <button type="submit" className={textLinkClassName}>
          Sign out
        </button>
      </form>
    </AuthFrame>
  );
}
