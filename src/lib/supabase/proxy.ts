import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { HOME_PATH, loginPathFor, routeAccess, safeNextPath } from "@/lib/auth/routes";
import { getSupabaseEnv } from "@/lib/env/public";
import type { Database } from "@/lib/supabase/types";

/**
 * Refreshes the Supabase session cookie and applies optimistic route guards:
 * signed-out visitors to private routes go to /login (remembering where they
 * were headed), signed-in visitors to the sign-in screens go to the app.
 * Pages, actions and RLS still verify the user themselves.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const access = routeAccess(pathname);
  const env = getSupabaseEnv();

  if (!env) {
    // Without Supabase nobody can sign in: keep private pages locked and let
    // the auth screens explain what to configure.
    return access === "protected"
      ? redirect(request, loginPathFor(pathname, search))
      : NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // Nothing may run between creating the client and this call: it verifies
  // the access token and refreshes it when it has expired.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  if (access === "protected" && !signedIn) {
    return redirect(request, loginPathFor(pathname, search), response);
  }
  if (access === "guest" && signedIn) {
    const next = safeNextPath(request.nextUrl.searchParams.get("next"), HOME_PATH);
    return redirect(request, next, response);
  }
  return response;
}

/** A redirect that keeps any refreshed session cookies and no-cache headers. */
function redirect(request: NextRequest, path: string, from?: NextResponse): NextResponse {
  const response = NextResponse.redirect(new URL(path, request.url));
  if (from) {
    for (const cookie of from.cookies.getAll()) response.cookies.set(cookie);
    for (const key of ["cache-control", "expires", "pragma"]) {
      const value = from.headers.get(key);
      if (value) response.headers.set(key, value);
    }
  }
  return response;
}
