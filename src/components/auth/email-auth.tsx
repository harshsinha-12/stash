"use client";

import Link from "next/link";
import { Tabs } from "radix-ui";
import * as React from "react";

import {
  sendMagicLink,
  signInWithPassword,
  signUpWithPassword,
  type AuthFormState,
} from "@/app/(auth)/actions";
import { CheckEmail, OrDivider, textLinkClassName } from "@/components/auth/auth-parts";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { PasswordInput } from "@/components/auth/password-input";
import { useFieldErrors } from "@/components/auth/use-field-errors";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FORGOT_PASSWORD_PATH } from "@/lib/auth/routes";
import {
  PASSWORD_MIN,
  currentPasswordSchema,
  emailSchema,
  newPasswordSchema,
} from "@/lib/auth/validation";
import { cn } from "@/lib/utils";

type Intent = "signin" | "signup";
type Method = "password" | "link";

const IDLE: AuthFormState = { status: "idle" };
const SIGN_IN_FIELDS = { email: emailSchema, password: currentPasswordSchema };
const SIGN_UP_FIELDS = { email: emailSchema, password: newPasswordSchema };
const LINK_FIELDS = { email: emailSchema };

/**
 * The body of /login and /signup: providers, then email with a password or a
 * one-time link. Once an email is sent the whole screen becomes a calm
 * "check your inbox" state; "Use a different email" starts over.
 */
export function EmailAuth({
  intent,
  next,
  header,
  banner,
  footer,
}: {
  intent: Intent;
  next?: string;
  header: React.ReactNode;
  banner?: React.ReactNode;
  footer: React.ReactNode;
}) {
  const [attempt, setAttempt] = React.useState(0);
  const [email, setEmail] = React.useState("");
  return (
    <EmailAuthAttempt
      key={attempt}
      intent={intent}
      next={next}
      header={header}
      banner={attempt === 0 ? banner : null}
      footer={footer}
      email={email}
      setEmail={setEmail}
      onStartOver={() => setAttempt((n) => n + 1)}
    />
  );
}

function EmailAuthAttempt({
  intent,
  next,
  header,
  banner,
  footer,
  email,
  setEmail,
  onStartOver,
}: {
  intent: Intent;
  next?: string;
  header: React.ReactNode;
  banner?: React.ReactNode;
  footer: React.ReactNode;
  email: string;
  setEmail: (value: string) => void;
  onStartOver: () => void;
}) {
  const [method, setMethod] = React.useState<Method>("password");
  const [passwordState, passwordAction] = React.useActionState(
    intent === "signin" ? signInWithPassword : signUpWithPassword,
    IDLE,
  );
  const [linkState, linkAction] = React.useActionState(sendMagicLink, IDLE);

  const sent =
    passwordState.status === "sent"
      ? { email: passwordState.email, kind: "confirm" as const }
      : linkState.status === "sent"
        ? { email: linkState.email, kind: "link" as const }
        : null;

  if (sent) {
    return (
      <CheckEmail
        email={sent.email}
        title={sent.kind === "confirm" ? "Confirm your email" : "Check your inbox"}
        actions={
          <>
            <Button size="lg" className="w-full" onClick={onStartOver}>
              Use a different email
            </Button>
            <p className="mt-4 text-sm text-muted-foreground">
              Nothing yet? Check your spam folder, or try again in a minute.
            </p>
          </>
        }
      >
        {sent.kind === "confirm"
          ? "Open it on this device to finish setting up your stash."
          : "Open it on this device to sign in. The link works once."}
      </CheckEmail>
    );
  }

  return (
    <>
      {header}
      {banner}
      <OAuthButtons next={next} />
      <OrDivider />
      <Tabs.Root value={method} onValueChange={(value) => setMethod(value as Method)}>
        <Tabs.List
          aria-label={intent === "signin" ? "Sign-in method" : "Sign-up method"}
          className="mb-5 grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5"
        >
          <MethodTab value="password">Password</MethodTab>
          <MethodTab value="link">Email link</MethodTab>
        </Tabs.List>
        <Tabs.Content value="password" className="outline-none">
          <PasswordForm
            intent={intent}
            next={next}
            email={email}
            setEmail={setEmail}
            state={passwordState}
            action={passwordAction}
          />
        </Tabs.Content>
        <Tabs.Content value="link" className="outline-none">
          <LinkForm
            intent={intent}
            next={next}
            email={email}
            setEmail={setEmail}
            state={linkState}
            action={linkAction}
          />
        </Tabs.Content>
      </Tabs.Root>
      {footer}
    </>
  );
}

function MethodTab({ value, children }: { value: Method; children: React.ReactNode }) {
  return (
    <Tabs.Trigger
      value={value}
      className={cn(
        "h-8 rounded-[8px] text-sm font-medium text-muted-foreground transition-[color,background-color,box-shadow] duration-150",
        "hover:text-foreground",
        "data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs",
        "dark:data-[state=active]:bg-accent",
      )}
    >
      {children}
    </Tabs.Trigger>
  );
}

type FormProps = {
  intent: Intent;
  next?: string;
  email: string;
  setEmail: (value: string) => void;
  state: AuthFormState;
  action: (formData: FormData) => void;
};

function PasswordForm({ intent, next, email, setEmail, state, action }: FormProps) {
  const [password, setPassword] = React.useState("");
  const fields = intent === "signin" ? SIGN_IN_FIELDS : SIGN_UP_FIELDS;
  const { errors, onBlurField, onChangeField, validateAll } = useFieldErrors(state, fields);
  const id = (field: string) => `${intent}-${field}`;

  return (
    <form
      action={action}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        if (!validateAll({ email, password }, id)) event.preventDefault();
      }}
    >
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      <Field id={id("email")} label="Email" error={errors.email}>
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
      <Field
        id={id("password")}
        label="Password"
        error={errors.password}
        hint={intent === "signup" ? `At least ${PASSWORD_MIN} characters.` : undefined}
        action={
          intent === "signin" ? (
            <Link href={FORGOT_PASSWORD_PATH} className={cn(textLinkClassName, "text-sm")}>
              Forgot password?
            </Link>
          ) : null
        }
      >
        {(control) => (
          <PasswordInput
            {...control}
            name="password"
            autoComplete={intent === "signin" ? "current-password" : "new-password"}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              onChangeField("password", event.target.value);
            }}
            onBlur={(event) => onBlurField("password", event.target.value)}
          />
        )}
      </Field>
      <SubmitButton
        className="mt-2"
        pendingLabel={intent === "signin" ? "Signing in…" : "Creating your account…"}
      >
        {intent === "signin" ? "Sign in" : "Create account"}
      </SubmitButton>
    </form>
  );
}

function LinkForm({ intent, next, email, setEmail, state, action }: FormProps) {
  const { errors, onBlurField, onChangeField, validateAll } = useFieldErrors(state, LINK_FIELDS);
  const id = (field: string) => `${intent}-link-${field}`;

  return (
    <form
      action={action}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        if (!validateAll({ email }, id)) event.preventDefault();
      }}
    >
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      <Field
        id={id("email")}
        label="Email"
        error={errors.email}
        hint={
          intent === "signin"
            ? "We'll email you a link that signs you in. No password needed."
            : "We'll email you a link to create your account. No password needed."
        }
      >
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
        {intent === "signin" ? "Email me a sign-in link" : "Email me a sign-up link"}
      </SubmitButton>
    </form>
  );
}
