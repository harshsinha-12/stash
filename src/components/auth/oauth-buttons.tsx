"use client";

import * as React from "react";

import { signInWithProvider, type AuthFormState } from "@/app/(auth)/actions";
import { GitHubMark, GoogleMark } from "@/components/auth/brand-icons";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";

const IDLE: AuthFormState = { status: "idle" };

/**
 * "Continue with Google / GitHub". One form, two submit buttons: the server
 * checks the provider is switched on before redirecting, so an unconfigured
 * provider gets a friendly line instead of a raw error page.
 */
export function OAuthButtons({ next }: { next?: string }) {
  const [state, formAction] = React.useActionState(signInWithProvider, IDLE);
  return (
    <form action={formAction} className="flex flex-col gap-2">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <SubmitButton
        variant="secondary"
        name="provider"
        value="google"
        pendingLabel="Opening Google…"
        icon={<GoogleMark className="size-4" />}
      >
        Continue with Google
      </SubmitButton>
      <SubmitButton
        variant="secondary"
        name="provider"
        value="github"
        pendingLabel="Opening GitHub…"
        icon={<GitHubMark className="size-4" />}
      >
        Continue with GitHub
      </SubmitButton>
      {state.status === "error" && state.message ? (
        <Alert tone="info" className="mt-1">
          {state.message}
        </Alert>
      ) : null}
    </form>
  );
}
