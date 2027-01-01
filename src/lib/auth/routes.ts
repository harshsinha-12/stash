/**
 * Who may open which route. Used by the proxy (optimistic redirects) and by
 * server code; data access is still guarded by RLS and server-side checks.
 */

export const HOME_PATH = "/dashboard";
export const LOGIN_PATH = "/login";
export const SIGNUP_PATH = "/signup";
export const ONBOARDING_PATH = "/onboarding";
export const FORGOT_PASSWORD_PATH = "/forgot-password";
export const RESET_PASSWORD_PATH = "/reset-password";
export const AUTH_CALLBACK_PATH = "/auth/callback";

/**
 * - `guest`: sign-in screens. Signed-in visitors are sent on to the app.
 * - `public`: anyone, signed in or not. Auth plumbing now; public profiles
 *   (`/u/<username>`) and shared shelves (`/share/<token>`) in Stage 5.
 *   Scheduled job endpoints (`/api/jobs/*`) are called by Supabase Cron with
 *   no session and check their own bearer secret, so they must not redirect.
 * - `protected`: everything else. Requires a session (and, inside the app,
 *   a finished profile).
 */
export type RouteAccess = "guest" | "public" | "protected";

const GUEST_PATHS = new Set([LOGIN_PATH, SIGNUP_PATH, FORGOT_PASSWORD_PATH]);
const PUBLIC_PATHS = new Set([RESET_PASSWORD_PATH]);
const PUBLIC_PREFIXES = ["/auth", "/u", "/share", "/api/jobs"];

function normalize(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

export function routeAccess(pathname: string): RouteAccess {
  const path = normalize(pathname);
  if (GUEST_PATHS.has(path)) return "guest";
  if (PUBLIC_PATHS.has(path)) return "public";
  if (PUBLIC_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return "public";
  }
  return "protected";
}

/** A path on this site: rooted, not protocol-relative, no backslashes or control characters. */
function isSameSitePath(value: string): boolean {
  return (
    value.length <= 2048 &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

/**
 * A same-site path to continue to after signing in. Anything that could
 * leave the site (absolute or protocol-relative URLs, backslash tricks,
 * control characters) or loop back into the auth screens falls back.
 *
 * The input and the parsed result are both checked: parsing removes dot
 * segments, so "/.//evil.example" would otherwise come out as the
 * protocol-relative "//evil.example".
 */
export function safeNextPath(raw: string | null | undefined, fallback = HOME_PATH): string {
  if (!raw || !isSameSitePath(raw)) return fallback;

  let url: URL;
  try {
    url = new URL(raw, "http://stash.invalid");
  } catch {
    return fallback;
  }
  if (url.origin !== "http://stash.invalid") return fallback;

  const result = `${url.pathname}${url.search}${url.hash}`;
  if (!isSameSitePath(result)) return fallback;
  // Encoded slashes and backslashes never appear in app paths, and some layers decode them.
  if (/%2f|%5c/i.test(url.pathname)) return fallback;

  const path = normalize(url.pathname);
  if (routeAccess(path) === "guest" || path === "/auth" || path.startsWith("/auth/")) {
    return fallback;
  }

  return result;
}

/** `/login`, carrying where the visitor was headed unless it is the default. */
export function loginPathFor(pathname: string, search = ""): string {
  const next = safeNextPath(`${pathname}${search}`);
  if (next === HOME_PATH) return LOGIN_PATH;
  return `${LOGIN_PATH}?${new URLSearchParams({ next }).toString()}`;
}

/** Appends `?next=` to an auth path when `next` is not the default destination. */
export function withNext(path: string, next: string | null | undefined): string {
  const safe = safeNextPath(next);
  if (safe === HOME_PATH) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${new URLSearchParams({ next: safe }).toString()}`;
}
