import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { callbackErrorKey } from "@/lib/auth/messages";
import {
  FORGOT_PASSWORD_PATH,
  LOGIN_PATH,
  RESET_PASSWORD_PATH,
  safeNextPath,
} from "@/lib/auth/routes";
import { getSupabaseEnv } from "@/lib/env/public";
import { createClient } from "@/lib/supabase/server";

const EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

/**
 * Where Supabase Auth sends people back to: OAuth, email confirmation, magic
 * links and password recovery. Default email templates arrive with a PKCE
 * `code`; custom templates may send a `token_hash` instead. Either way the
 * session is set as an httpOnly-capable cookie on this response.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const flow = searchParams.get("flow");
  const type = searchParams.get("type");
  const isRecovery = flow === "recovery" || type === "recovery";
  const next = isRecovery ? RESET_PASSWORD_PATH : safeNextPath(searchParams.get("next"));

  const fail = (key: string) => {
    if (key === "link_other_browser" && flow === "signup") {
      // The email address is confirmed before the code exchange, so only the
      // automatic sign-in was lost (the link was opened in another browser).
      return redirectTo(request, `${LOGIN_PATH}?notice=email_confirmed`);
    }
    const page = isRecovery ? FORGOT_PASSWORD_PATH : LOGIN_PATH;
    return redirectTo(request, `${page}?error=${encodeURIComponent(key)}`);
  };

  const providerError = searchParams.get("error_code") ?? searchParams.get("error");
  if (providerError) return fail(callbackErrorKey(providerError));
  if (!getSupabaseEnv()) return fail("link_invalid");

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail(callbackErrorKey(error.code));
    return redirectTo(request, next);
  }

  if (tokenHash && type && EMAIL_OTP_TYPES.has(type as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });
    if (error) return fail(callbackErrorKey(error.code));
    return redirectTo(request, next);
  }

  return fail("link_invalid");
}

/**
 * A same-origin redirect with a relative Location, so the browser stays on
 * the host it used (where the session cookie was just set) even when the
 * server sees itself under another name, e.g. behind a proxy or `localhost`
 * vs `127.0.0.1`. `path` always comes from `safeNextPath` or a fixed route.
 */
function redirectTo(_request: NextRequest, path: string) {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: path, "Cache-Control": "private, no-store" },
  });
}
