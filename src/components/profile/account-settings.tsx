"use client";

import { Check } from "lucide-react";
import * as React from "react";

import {
  updateTimeZone,
  updateUsername,
  type SettingsFieldState,
} from "@/app/(app)/settings/actions";
import { TimeZoneField } from "@/components/profile/time-zone-field";
import {
  UsernameField,
  usernameSubmittable,
  type UsernameState,
} from "@/components/profile/username-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { canonicalTimeZone, type TimeZoneOption } from "@/lib/time-zones";

const IDLE: SettingsFieldState = { status: "idle" };

function SavedNote() {
  return (
    <span
      role="status"
      className="inline-flex h-10 animate-in items-center gap-1.5 text-sm font-medium text-mint-ink duration-200 fade-in-0"
    >
      <Check className="size-4" strokeWidth={2.25} aria-hidden="true" />
      Saved
    </span>
  );
}

export function UsernameSettingsForm({ username }: { username: string }) {
  const [state, action] = React.useActionState(updateUsername, IDLE);
  const [value, setValue] = React.useState(username);
  const [fieldState, setFieldState] = React.useState<UsernameState>("current");
  const justSaved = state.status === "saved" && state.value === value;
  const changed = value !== username;

  return (
    <form action={action} className="flex w-full max-w-md items-start gap-2">
      <div className="min-w-0 flex-1">
        <UsernameField
          id="settings-username"
          defaultValue={username}
          currentUsername={username}
          onValueChange={setValue}
          onStateChange={setFieldState}
          serverError={
            state.status === "error" ? { value: state.value, message: state.message } : null
          }
        />
      </div>
      {justSaved && !changed ? (
        <SavedNote />
      ) : (
        <SubmitButton
          variant="secondary"
          className="w-auto"
          pendingLabel="Saving"
          disabled={!changed || !usernameSubmittable(fieldState)}
        >
          Save
        </SubmitButton>
      )}
    </form>
  );
}

export function TimeZoneSettingsForm({
  timeZone,
  options,
}: {
  timeZone: string;
  options: TimeZoneOption[];
}) {
  const [state, action] = React.useActionState(updateTimeZone, IDLE);
  const saved = canonicalTimeZone(timeZone);
  const [value, setValue] = React.useState(saved);
  const justSaved = state.status === "saved" && state.value === value;
  const changed = value !== saved;

  return (
    <form action={action} className="flex w-full max-w-md items-start gap-2">
      <div className="min-w-0 flex-1">
        <TimeZoneField
          id="settings-timezone"
          options={options}
          defaultValue={saved}
          onValueChange={setValue}
          invalid={state.status === "error"}
          describedBy={state.status === "error" ? "settings-timezone-error" : undefined}
        />
        {state.status === "error" ? (
          <p id="settings-timezone-error" className="text-sm text-destructive">
            {state.message}
          </p>
        ) : null}
      </div>
      {justSaved && !changed ? (
        <SavedNote />
      ) : (
        <SubmitButton
          variant="secondary"
          className="w-auto"
          pendingLabel="Saving"
          disabled={!changed}
        >
          Save
        </SubmitButton>
      )}
    </form>
  );
}
