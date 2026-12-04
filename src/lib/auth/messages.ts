/**
 * Plain-language copy for auth outcomes. Supabase Auth error codes are mapped
 * to one helpful line; unknown errors fall back to a generic message (the
 * detail is logged on the server, never shown).
 */

type AuthErrorLike = { code?: string | null; status?: number | null; name?: string | null };

const AUTH_ERROR_COPY: Record<string, string> = {
  invalid_credentials: "That email and password don't match. Try again or reset your password.",
  email_not_confirmed: "Confirm your email first. The link is in your inbox.",
  user_already_exists: "There's already an account with this email. Sign in instead.",
  email_exists: "There's already an account with this email. Sign in instead.",
  weak_password: "Choose a stronger password: longer, and harder to guess.",
  same_password: "Your new password must be different from the current one.",
  over_email_send_rate_limit: "We've sent a few emails already. Wait a minute, then try again.",
  over_request_rate_limit: "Too many attempts in a row. Wait a minute, then try again.",
  email_address_invalid: "That email address can't receive mail. Try another one.",
  email_address_not_authorized: "That email address can't receive mail. Try another one.",
  signup_disabled: "New sign-ups are paused right now.",
  email_provider_disabled: "Email sign-in is turned off for now.",
  otp_expired: "That link has expired. Request a new one.",
  session_not_found: "Your session ended. Sign in again.",
  session_expired: "Your session ended. Sign in again.",
  reauthentication_needed: "For security, sign in again before changing your password.",
};

export const GENERIC_AUTH_ERROR = "Something went wrong on our side. Please try again.";
export const NETWORK_AUTH_ERROR =
  "We couldn't reach the sign-in service. Check your connection and try again.";

export function authErrorMessage(error: AuthErrorLike | null | undefined): string {
  if (!error) return GENERIC_AUTH_ERROR;
  if (error.code && AUTH_ERROR_COPY[error.code]) return AUTH_ERROR_COPY[error.code]!;
  if (error.name === "AuthRetryableFetchError" || error.status === 0) return NETWORK_AUTH_ERROR;
  if (error.status === 429) return AUTH_ERROR_COPY.over_request_rate_limit!;
  return GENERIC_AUTH_ERROR;
}

/** Banners for `?error=` and `?notice=` on the auth screens. */
export type AuthBanner = { tone: "error" | "info" | "success"; message: string };

const BANNERS: Record<string, AuthBanner> = {
  link_expired: {
    tone: "error",
    message: "That link has expired or was already used. Request a new one below.",
  },
  link_invalid: {
    tone: "error",
    message: "That link didn't work. Request a new one below.",
  },
  link_other_browser: {
    tone: "info",
    message: "Open the link in the browser you requested it from, or request a new one here.",
  },
  oauth_failed: {
    tone: "error",
    message: "Sign-in with that provider didn't finish. Try again, or use your email.",
  },
  access_denied: {
    tone: "info",
    message: "Sign-in was cancelled. Pick another way to continue.",
  },
  session_expired: { tone: "info", message: "Your session ended. Sign in again to continue." },
  email_confirmed: { tone: "success", message: "Email confirmed. Sign in to continue." },
  password_updated: {
    tone: "success",
    message: "Password updated. Sign in with your new password.",
  },
  signed_out: { tone: "info", message: "You're signed out. See you soon." },
};

export function authBanner(params: {
  error?: string | string[] | null;
  notice?: string | string[] | null;
}): AuthBanner | null {
  const pick = (value: string | string[] | null | undefined) =>
    typeof value === "string" ? value : Array.isArray(value) ? value[0] : undefined;
  const key = pick(params.error) ?? pick(params.notice);
  if (!key) return null;
  return BANNERS[key] ?? (pick(params.error) ? BANNERS.link_invalid! : null);
}

/** Error codes on the redirect back from Supabase Auth, mapped to a banner key. */
export function callbackErrorKey(code: string | null | undefined): string {
  switch (code) {
    case "otp_expired":
    case "flow_state_expired":
      return "link_expired";
    case "access_denied":
      return "access_denied";
    case "bad_code_verifier":
    case "pkce_code_verifier_not_found":
    case "flow_state_not_found":
      return "link_other_browser";
    case "bad_oauth_callback":
    case "bad_oauth_state":
    case "oauth_provider_not_supported":
    case "provider_disabled":
      return "oauth_failed";
    default:
      return "link_invalid";
  }
}

export type OAuthProvider = "google" | "github";

export const OAUTH_PROVIDERS: Record<OAuthProvider, { label: string }> = {
  google: { label: "Google" },
  github: { label: "GitHub" },
};

export function providerUnavailableMessage(provider: OAuthProvider): string {
  return `${OAUTH_PROVIDERS[provider].label} sign-in isn't set up yet. Use your email for now.`;
}

/** Profile write errors (Postgres via PostgREST) mapped to form fields. */
export function profileErrorFields(error: { code?: string; message?: string } | null): {
  username?: string;
  timezone?: string;
  form?: string;
} {
  if (!error) return {};
  const message = error.message ?? "";
  if (error.code === "23505" && message.includes("username")) {
    return { username: "That username was just taken. Try another." };
  }
  if (error.code === "23514" && message.includes("reserved")) {
    return { username: "That username is reserved. Try another." };
  }
  if (error.code === "23514" && message.includes("username")) {
    return { username: "That username isn't valid." };
  }
  if (error.code === "22023" && message.includes("time zone")) {
    return { timezone: "Choose a time zone from the list." };
  }
  return { form: "We couldn't save your profile. Please try again." };
}
