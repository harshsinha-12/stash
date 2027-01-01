/**
 * Public environment: safe in the browser and inlined at build time, so every
 * value is read with a literal `process.env.NEXT_PUBLIC_*` expression.
 *
 * Supabase is optional. With neither variable set the app still builds and
 * runs: auth screens explain what is missing and private routes stay locked.
 * With Supabase on, production servers also need NEXT_PUBLIC_SITE_URL (see
 * `siteUrlRequiredError`).
 * A half-set or malformed value is a configuration mistake and throws an
 * `EnvError` naming the variable (never its value), failing the build early.
 *
 * Server-only secrets live in `./server`.
 */
import { z } from "zod";

import {
  blankToUndefined,
  EnvError,
  invalidVariables,
  isBrowserSafeKey,
  isSecretKey,
  missingVariables,
  supabaseKeyKind,
} from "./shared";

export { EnvError } from "./shared";

const httpUrl = z.url({
  protocol: /^https?$/,
  error: "must be an http(s) URL, e.g. http://127.0.0.1:54321 or https://<ref>.supabase.co.",
});

const browserKey = z.string().superRefine((key, ctx) => {
  const kind = supabaseKeyKind(key);
  if (isBrowserSafeKey(kind)) return;
  ctx.addIssue({
    code: "custom",
    message: isSecretKey(kind)
      ? "holds a secret key. NEXT_PUBLIC_ values ship to the browser: use the publishable key (sb_publishable_...) or the legacy anon key."
      : "is not a Supabase publishable key (sb_publishable_...) or legacy anon key.",
  });
});

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: httpUrl.optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: browserKey.optional(),
  NEXT_PUBLIC_SITE_URL: httpUrl.optional(),
});

export type SupabaseEnv = { url: string; anonKey: string };
export type PublicEnv = { supabase: SupabaseEnv | null; siteUrl: string | null };

export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: blankToUndefined(process.env.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: blankToUndefined(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    NEXT_PUBLIC_SITE_URL: blankToUndefined(process.env.NEXT_PUBLIC_SITE_URL),
  });
  if (!parsed.success) throw invalidVariables(parsed.error);

  const {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
    NEXT_PUBLIC_SITE_URL: siteUrl,
  } = parsed.data;

  if (Boolean(url) !== Boolean(anonKey)) {
    const [missing, present] = url
      ? ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_URL"]
      : ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
    throw missingVariables(
      [missing],
      `${present} is set, so ${missing} is required too (or unset both to run without sign-in).`,
    );
  }

  return {
    supabase: url && anonKey ? { url: url.replace(/\/+$/, ""), anonKey } : null,
    siteUrl: siteUrl ? siteUrl.replace(/\/+$/, "") : null,
  };
}

/** The public Supabase settings, or `null` when the app runs without a backend. */
export function getSupabaseEnv(): SupabaseEnv | null {
  return getPublicEnv().supabase;
}

export class SupabaseNotConfiguredError extends EnvError {
  constructor() {
    super(
      missingVariables(
        ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"],
        "Copy .env.example to .env.local; `npm run db:start` prints local values.",
      ).message,
    );
    this.name = "SupabaseNotConfiguredError";
  }
}

export function requireSupabaseEnv(): SupabaseEnv {
  const env = getSupabaseEnv();
  if (!env) throw new SupabaseNotConfiguredError();
  return env;
}

/**
 * Production servers with Supabase must pin the origin auth email and OAuth
 * links point to; only development falls back to request headers. Enforced
 * whenever a link is built (src/lib/auth/origin.ts), where the auth actions
 * turn it into a "not set up" message. Not enforced when the config loads,
 * so `next typegen` and builds keep working.
 */
export function siteUrlRequiredError(): EnvError {
  return missingVariables(
    ["NEXT_PUBLIC_SITE_URL"],
    "Production servers with Supabase need it: auth email and OAuth links point to this origin, never to request headers.",
  );
}
