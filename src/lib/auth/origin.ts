import "server-only";

import { headers } from "next/headers";

import { AUTH_CALLBACK_PATH, safeNextPath } from "@/lib/auth/routes";
import { getPublicEnv, siteUrlRequiredError } from "@/lib/env/public";

/**
 * The origin for links Supabase emails or redirects to (confirmations, magic
 * links, password resets, OAuth).
 *
 * NEXT_PUBLIC_SITE_URL wins when it is set, so request headers (`Origin`,
 * `X-Forwarded-Host`) can never choose where a reset link points; that keeps
 * reset-link poisoning off the table even if the Supabase redirect allow list
 * is ever widened. Set it to the exact origin people browse: PKCE needs the
 * callback on the host that started sign-in.
 *
 * In production it is required (this throws an `EnvError` naming it), so the
 * header fallback below only runs in development and tests, where Supabase
 * Auth's redirect allow list (exact hosts, no wildcard hosts) is the guard.
 */
export async function getRequestOrigin(): Promise<string> {
  const site = getPublicEnv().siteUrl;
  if (site) return new URL(site).origin;
  if (process.env.NODE_ENV === "production") throw siteUrlRequiredError();

  const h = await headers();
  const origin = h.get("origin");
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) return origin;

  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) {
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }

  return "http://localhost:3000";
}

export type CallbackFlow = "signup" | "magiclink" | "recovery" | "oauth";

/** Absolute /auth/callback URL carrying the post-sign-in destination. */
export async function callbackUrl(next: string | null | undefined, flow: CallbackFlow) {
  const params = new URLSearchParams({ next: safeNextPath(next), flow });
  return `${await getRequestOrigin()}${AUTH_CALLBACK_PATH}?${params.toString()}`;
}
