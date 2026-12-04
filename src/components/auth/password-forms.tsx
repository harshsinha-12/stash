"use client";

import Link from "next/link";
import * as React from "react";

import { requestPasswordReset, updatePassword, type AuthFormState } from "@/app/(auth)/actions";
import { CheckEmail, textLinkClassName } from "@/components/auth/auth-parts";
import { PasswordInput } from "@/components/auth/password-input";
import { useFieldErrors } from "@/components/auth/use-field-errors";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { LOGIN_PATH } from "@/lib/auth/routes";
import { PASSWORD_MIN, emailSchema, newPasswordSchema } from "@/lib/auth/validation";

const IDLE: AuthFormState = { status: "idle" };
const EMAIL_FIELDS = { email: emailSchema };
const PASSWORD_FIELDS = { password: newPasswordSchema };

/** /forgot-password: ask for a reset link. Same answer for every address. */
export function ForgotPasswordForm({
  header,
  banner,
}: {
  header: React.ReactNode;
  banner?: React.ReactNode;
}) {
  const [attempt, setAttempt] = React.useState(0);
  const [email, setEmail] = React.useState("");
  return (
    <ForgotPasswordAttempt
      key={attempt}
      header={header}
      banner={attempt === 0 ? banner : null}
      email={email}
      setEmail={setEmail}
      onStartOver={() => setAttempt((n) => n + 1)}
    />
  );
}

function ForgotPasswordAttempt({
  header,
  banner,
  email,
  setEmail,
  onStartOver,
}: {
  header: React.ReactNode;
  banner?: React.ReactNode;
  email: string;
  setEmail: (value: string) => void;
  onStartOver: () => void;
}) {
  const [state, action] = React.useActionState(requestPasswordReset, IDLE);
  const { errors, onBlurField, onChangeField, validateAll } = useFieldErrors(state, EMAIL_FIELDS);

  if (state.status === "sent") {
    return (
      <CheckEmail
        email={state.email}
        actions={
          <>
            <Button size="lg" className="w-full" onClick={onStartOver}>
              Use a different email
            </Button>
            <p className="mt-4 text-sm text-muted-foreground">
              Remembered it?{" "}
              <Link href={LOGIN_PATH} className={textLinkClassName}>
                Back to sign in
              </Link>
            </p>
          </>
        }
      >
        If there&apos;s an account for it, the link to choose a new password is on its way. Open it
        on this device.
      </CheckEmail>
    );
  }

  return (
    <>
      {header}
      {banner}
      <form
        action={action}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          if (!validateAll({ email }, () => "reset-email")) event.preventDefault();
        }}
      >
        {state.status === "error" && state.message ? (
          <Alert tone="error">{state.message}</Alert>
        ) : null}
        <Field id="reset-email" label="Email" error={errors.email}>
          {(control) => (
            <Input
              {...control}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                onChangeField("email", event.target.value);
              }}
              onBlur={(event) => onBlurField("email", event.target.value)}
            />
          )}
        </Field>
        <SubmitButton className="mt-2" pendingLabel="Sending your link…">
          Email me a reset link
        </SubmitButton>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href={LOGIN_PATH} className={textLinkClassName}>
          Back to sign in
        </Link>
      </p>
    </>
  );
}

/** /reset-password: choose a new password after following a recovery link. */
export function ResetPasswordForm() {
  const [state, action] = React.useActionState(updatePassword, IDLE);
  const [password, setPassword] = React.useState("");
  const { errors, onBlurField, onChangeField, validateAll } = useFieldErrors(
    state,
    PASSWORD_FIELDS,
  );

  return (
    <form
      action={action}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        if (!validateAll({ password }, () => "new-password")) event.preventDefault();
      }}
    >
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      <Field
        id="new-password"
        label="New password"
        error={errors.password}
        hint={`At least ${PASSWORD_MIN} characters.`}
      >
        {(control) => (
          <PasswordInput
            {...control}
            name="password"
            autoComplete="new-password"
            autoFocus
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              onChangeField("password", event.target.value);
            }}
            onBlur={(event) => onBlurField("password", event.target.value)}
          />
        )}
      </Field>
      <SubmitButton className="mt-2" pendingLabel="Saving…">
        Save new password
      </SubmitButton>
    </form>
  );
}
