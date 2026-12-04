import "server-only";

import { headers } from "next/headers";

import { AUTH_CALLBACK_PATH, safeNextPath } from "@/lib/auth/routes";
import { getPublicEnv } from "@/lib/env/public";

/**
 * The origin the visitor is using, for links Supabase emails or redirects to.
 * PKCE needs the callback on the same host that started sign-in, so the
 * request's own origin wins; NEXT_PUBLIC_SITE_URL is the fallback. Supabase
 * Auth only redirects to URLs on its allow list either way.
 */
export async function getRequestOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) return origin;

  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) {
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  }

  return getPublicEnv().siteUrl ?? "http://localhost:3000";
}

export type CallbackFlow = "signup" | "magiclink" | "recovery" | "oauth";

/** Absolute /auth/callback URL carrying the post-sign-in destination. */
export async function callbackUrl(next: string | null | undefined, flow: CallbackFlow) {
  const params = new URLSearchParams({ next: safeNextPath(next), flow });
  return `${await getRequestOrigin()}${AUTH_CALLBACK_PATH}?${params.toString()}`;
}
