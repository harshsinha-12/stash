"use client";

import * as React from "react";

import { completeOnboarding, type OnboardingState } from "@/app/onboarding/actions";
import { TimeZoneField } from "@/components/profile/time-zone-field";
import {
  UsernameField,
  usernameSubmittable,
  type UsernameState,
} from "@/components/profile/username-field";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { TimeZoneOption } from "@/lib/time-zones";

const IDLE: OnboardingState = { status: "idle" };

export function OnboardingForm({
  suggestion,
  timeZones,
  defaultTimeZone,
  preferDetectedTimeZone,
}: {
  suggestion: string;
  timeZones: TimeZoneOption[];
  defaultTimeZone: string;
  preferDetectedTimeZone: boolean;
}) {
  const [state, action] = React.useActionState(completeOnboarding, IDLE);
  const [usernameState, setUsernameState] = React.useState<UsernameState>(
    suggestion ? "checking" : "empty",
  );
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};

  return (
    <form action={action} className="flex flex-col gap-6">
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="onboarding-username" className="text-sm font-medium">
          Username
        </label>
        <UsernameField
          id="onboarding-username"
          defaultValue={suggestion}
          autoFocus
          onStateChange={setUsernameState}
          serverError={
            errors.username && state.status === "error"
              ? { value: state.username ?? "", message: errors.username }
              : null
          }
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="onboarding-timezone" className="text-sm font-medium">
          Time zone
        </label>
        <TimeZoneField
          id="onboarding-timezone"
          options={timeZones}
          defaultValue={defaultTimeZone}
          preferDetected={preferDetectedTimeZone}
          invalid={Boolean(errors.timezone)}
          describedBy={errors.timezone ? "onboarding-timezone-error" : undefined}
        />
        {errors.timezone ? (
          <p id="onboarding-timezone-error" className="text-sm text-destructive">
            {errors.timezone}
          </p>
        ) : null}
      </div>

      <SubmitButton
        className="mt-1"
        disabled={!usernameSubmittable(usernameState)}
        pendingLabel="Setting up your stash…"
      >
        Continue to Stash
      </SubmitButton>
    </form>
  );
}
