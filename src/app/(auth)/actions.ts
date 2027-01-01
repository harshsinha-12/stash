"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import {
  authErrorMessage,
  GENERIC_AUTH_ERROR,
  providerUnavailableMessage,
  type OAuthProvider,
} from "@/lib/auth/messages";
import { callbackUrl, type CallbackFlow } from "@/lib/auth/origin";
import { HOME_PATH, LOGIN_PATH, ONBOARDING_PATH, safeNextPath } from "@/lib/auth/routes";
import { getCurrentUser } from "@/lib/auth/session";
import {
  currentPasswordSchema,
  emailSchema,
  fieldErrorsFrom,
  newPasswordSchema,
  type FieldErrors,
} from "@/lib/auth/validation";
import { EnvError, getSupabaseEnv } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState =
  | { status: "idle" }
  | { status: "error"; message?: string; fieldErrors?: FieldErrors; email?: string }
  | { status: "sent"; email: string };

const NOT_CONFIGURED: AuthFormState = {
  status: "error",
  message: "Sign-in isn't set up on this server yet.",
};

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function logAuthError(action: string, error: { code?: string; status?: number; message: string }) {
  console.error(`[auth] ${action} failed`, {
    code: error.code,
    status: error.status,
    message: error.message,
  });
}

/**
 * The /auth/callback URL for an email or OAuth redirect, or null when this
 * server can't build one safely (production without NEXT_PUBLIC_SITE_URL).
 */
async function authLink(next: string | null, flow: CallbackFlow): Promise<string | null> {
  try {
    return await callbackUrl(next, flow);
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
    console.error("[auth] cannot build auth links:", error.message);
    return null;
  }
}

// --- Email and password -------------------------------------------------------

const signInSchema = z.object({ email: emailSchema, password: currentPasswordSchema });

export async function signInWithPassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!getSupabaseEnv()) return NOT_CONFIGURED;
  const email = text(formData, "email");
  const parsed = signInSchema.safeParse({ email, password: text(formData, "password") });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code !== "invalid_credentials") logAuthError("sign in", error);
    return { status: "error", message: authErrorMessage(error), email };
  }
  redirect(safeNextPath(text(formData, "next")));
}

const signUpSchema = z.object({ email: emailSchema, password: newPasswordSchema });

export async function signUpWithPassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!getSupabaseEnv()) return NOT_CONFIGURED;
  const email = text(formData, "email");
  const parsed = signUpSchema.safeParse({ email, password: text(formData, "password") });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error), email };
  }

  const emailRedirectTo = await authLink(ONBOARDING_PATH, "signup");
  if (!emailRedirectTo) return NOT_CONFIGURED;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo },
  });
  if (error) {
    if (error.code === "weak_password") {
      return { status: "error", fieldErrors: { password: authErrorMessage(error) }, email };
    }
    logAuthError("sign up", error);
    return { status: "error", message: authErrorMessage(error), email };
  }

  // Email confirmation off (e.g. some local setups): the user is signed in.
  if (data.session) redirect(ONBOARDING_PATH);
  // Otherwise the same answer for new and existing addresses, so the form
  // never reveals who has an account.
  return { status: "sent", email: parsed.data.email };
}

// --- Magic link -------------------------------------------------------------------

export async function sendMagicLink(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!getSupabaseEnv()) return NOT_CONFIGURED;
  const email = text(formData, "email");
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) {
    return { status: "error", fieldErrors: { email: parsed.error.issues[0]?.message }, email };
  }

  const emailRedirectTo = await authLink(text(formData, "next"), "magiclink");
  if (!emailRedirectTo) return NOT_CONFIGURED;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: { emailRedirectTo, shouldCreateUser: true },
  });
  if (error) {
    logAuthError("magic link", error);
    return { status: "error", message: authErrorMessage(error), email };
  }
  return { status: "sent", email: parsed.data };
}

// --- Google and GitHub --------------------------------------------------------------

const providerSchema = z.enum(["google", "github"]);

/** Which OAuth providers are switched on in Supabase Auth (public endpoint). */
async function isProviderEnabled(provider: OAuthProvider): Promise<boolean> {
  const env = getSupabaseEnv();
  if (!env) return false;
  try {
    const response = await fetch(`${env.url}/auth/v1/settings`, {
      headers: { apikey: env.anonKey },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const settings = (await response.json()) as { external?: Record<string, boolean> };
    return settings.external?.[provider] === true;
  } catch {
    return false;
  }
}

export async function signInWithProvider(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!getSupabaseEnv()) return NOT_CONFIGURED;
  const parsed = providerSchema.safeParse(text(formData, "provider"));
  if (!parsed.success) return { status: "error", message: GENERIC_AUTH_ERROR };
  const provider = parsed.data;

  if (!(await isProviderEnabled(provider))) {
    return { status: "error", message: providerUnavailableMessage(provider) };
  }

  const redirectTo = await authLink(text(formData, "next"), "oauth");
  if (!redirectTo) return NOT_CONFIGURED;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) {
    if (error) logAuthError(`${provider} sign in`, error);
    return { status: "error", message: authErrorMessage(error) };
  }
  redirect(data.url);
}

// --- Password reset ---------------------------------------------------------------

export async function requestPasswordReset(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!getSupabaseEnv()) return NOT_CONFIGURED;
  const email = text(formData, "email");
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) {
    return { status: "error", fieldErrors: { email: parsed.error.issues[0]?.message }, email };
  }

  const redirectTo = await authLink(null, "recovery");
  if (!redirectTo) return NOT_CONFIGURED;

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo });
  if (error && (error.status === 429 || error.code?.startsWith("over_"))) {
    return { status: "error", message: authErrorMessage(error), email };
  }
  if (error) logAuthError("password reset", error);
  // Same answer whether or not the address has an account.
  return { status: "sent", email: parsed.data };
}

export async function updatePassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (!getSupabaseEnv()) return NOT_CONFIGURED;
  const user = await getCurrentUser();
  if (!user) redirect(`${LOGIN_PATH}?error=session_expired`);

  const parsed = newPasswordSchema.safeParse(text(formData, "password"));
  if (!parsed.success) {
    return { status: "error", fieldErrors: { password: parsed.error.issues[0]?.message } };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) {
    if (error.code === "weak_password" || error.code === "same_password") {
      return { status: "error", fieldErrors: { password: authErrorMessage(error) } };
    }
    logAuthError("update password", error);
    return { status: "error", message: authErrorMessage(error) };
  }
  redirect(HOME_PATH);
}

// --- Sign out ---------------------------------------------------------------------

/** Ends this device's session. Other devices stay signed in. */
export async function signOut(): Promise<void> {
  if (getSupabaseEnv()) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) logAuthError("sign out", error);
  }
  redirect(`${LOGIN_PATH}?notice=signed_out`);
}
