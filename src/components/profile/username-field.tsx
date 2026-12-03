"use client";

import { Check, LoaderCircle, X } from "lucide-react";
import * as React from "react";

import { InputGroup } from "@/components/ui/input";
import { normalizeUsername, USERNAME_MAX, usernameIssue } from "@/lib/auth/validation";
import { createClient } from "@/lib/supabase/client";
import type { UsernameStatus } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

type RemoteCheck = { value: string; status: UsernameStatus | "checking" | "error" };

export type UsernameState =
  | "empty"
  | "short"
  | "invalid"
  | "checking"
  | "available"
  | "current"
  | "taken"
  | "reserved"
  | "error";

const CHECK_DELAY_MS = 300;

/** Whether a form may be submitted with the username in this state. */
export function usernameSubmittable(state: UsernameState): boolean {
  return state === "available" || state === "current" || state === "checking" || state === "error";
}

/**
 * Username input with live availability. Format is checked instantly in the
 * browser; availability comes from `public.username_status`, which answers
 * for the signed-in user without exposing anyone's profile. The server
 * action re-checks everything on submit.
 */
export function UsernameField({
  id,
  name = "username",
  defaultValue = "",
  currentUsername = null,
  serverError,
  onStateChange,
  onValueChange,
  autoFocus,
}: {
  id: string;
  name?: string;
  defaultValue?: string;
  currentUsername?: string | null;
  /** Error from the last submit; shown until the value changes. */
  serverError?: { value: string; message: string } | null;
  onStateChange?: (state: UsernameState) => void;
  onValueChange?: (value: string) => void;
  autoFocus?: boolean;
}) {
  const [value, setValue] = React.useState(defaultValue);
  const [touched, setTouched] = React.useState(false);
  const [remote, setRemote] = React.useState<RemoteCheck | null>(() =>
    needsRemoteCheck(defaultValue, currentUsername)
      ? { value: defaultValue, status: "checking" }
      : null,
  );
  const latest = React.useRef(0);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const runCheck = React.useCallback((candidate: string) => {
    const request = ++latest.current;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      let status: RemoteCheck["status"] = "error";
      try {
        const { data, error } = await createClient().rpc("username_status", { candidate });
        if (!error && typeof data === "string") status = data as UsernameStatus;
      } catch {
        status = "error";
      }
      if (request === latest.current) setRemote({ value: candidate, status });
    }, CHECK_DELAY_MS);
  }, []);

  // Check the prefilled suggestion once on mount; later checks run from onChange.
  React.useEffect(() => {
    if (needsRemoteCheck(defaultValue, currentUsername)) runCheck(defaultValue);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const state = deriveState(value, currentUsername, remote);
  const message =
    serverError && serverError.value === value
      ? { tone: "error" as const, text: serverError.message }
      : describe(state, value, touched);

  const onStateChangeRef = React.useRef(onStateChange);
  React.useEffect(() => {
    onStateChangeRef.current = onStateChange;
  });
  React.useEffect(() => {
    onStateChangeRef.current?.(state);
  }, [state]);

  const invalid = message.tone === "error";
  const messageId = `${id}-message`;

  return (
    <div className="flex flex-col gap-1.5">
      <InputGroup
        id={id}
        name={name}
        prefix="@"
        value={value}
        maxLength={USERNAME_MAX + 10}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        aria-invalid={invalid || undefined}
        aria-describedby={messageId}
        onChange={(event) => {
          const next = normalizeUsername(event.target.value);
          setValue(next);
          onValueChange?.(next);
          if (needsRemoteCheck(next, currentUsername)) {
            setRemote({ value: next, status: "checking" });
            runCheck(next);
          } else {
            latest.current++;
            clearTimeout(timer.current);
            setRemote(null);
          }
        }}
        onBlur={() => setTouched(true)}
        suffix={<StatusIcon state={state} />}
      />
      <p
        id={messageId}
        aria-live="polite"
        className={cn(
          "min-h-5 text-sm",
          message.tone === "error" && "text-destructive",
          message.tone === "success" && "text-mint-ink",
          message.tone === "muted" && "text-muted-foreground",
        )}
      >
        {message.text}
      </p>
    </div>
  );
}

function needsRemoteCheck(value: string, current: string | null): boolean {
  return value.length > 0 && usernameIssue(value) === null && value !== current;
}

function deriveState(
  value: string,
  current: string | null,
  remote: RemoteCheck | null,
): UsernameState {
  if (!value) return "empty";
  const issue = usernameIssue(value);
  if (issue) return isOnlyShort(value) ? "short" : "invalid";
  if (value === current) return "current";
  if (!remote || remote.value !== value) return "checking";
  return remote.status;
}

/** Too short but otherwise fine: a hint while typing, not an error. */
function isOnlyShort(value: string): boolean {
  return value.length < 3 && /^[a-z0-9][a-z0-9_-]*$/.test(value);
}

function describe(
  state: UsernameState,
  value: string,
  touched: boolean,
): { tone: "muted" | "error" | "success"; text: string } {
  switch (state) {
    case "empty":
      return touched
        ? { tone: "error", text: "Choose a username." }
        : { tone: "muted", text: "3 to 30 characters: lowercase letters, numbers, - and _." };
    case "short":
      return { tone: touched ? "error" : "muted", text: "Use at least 3 characters." };
    case "invalid":
      return { tone: "error", text: usernameIssue(value) ?? "That username isn't valid." };
    case "checking":
      return { tone: "muted", text: "Checking availability…" };
    case "available":
      return { tone: "success", text: `@${value} is available.` };
    case "current":
      return { tone: "muted", text: "This is your current username." };
    case "taken":
      return { tone: "error", text: `@${value} is already taken. Try another.` };
    case "reserved":
      return { tone: "error", text: `@${value} is reserved. Try another.` };
    case "error":
      return { tone: "muted", text: "Couldn't check right now. We'll confirm when you save." };
  }
}

function StatusIcon({ state }: { state: UsernameState }) {
  const base = "size-4 transition-opacity duration-150";
  let icon: React.ReactNode = null;
  if (state === "checking") {
    icon = (
      <LoaderCircle className={cn(base, "animate-spin text-subtle-foreground")} strokeWidth={2} />
    );
  } else if (state === "available") {
    icon = <Check className={cn(base, "text-mint-ink")} strokeWidth={2.25} />;
  } else if (state === "taken" || state === "reserved" || state === "invalid") {
    icon = <X className={cn(base, "text-destructive")} strokeWidth={2.25} />;
  }
  return (
    <span aria-hidden="true" className="flex size-7 items-center justify-center">
      {icon}
    </span>
  );
}
