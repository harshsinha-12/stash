/**
 * Server-only environment. Importing this from a Client Component fails the
 * build, so secrets cannot reach the browser bundle.
 *
 * `DATABASE_URL` is deliberately absent: only the Supabase CLI uses it
 * (`npm run db:push`, see scripts/db-push.mjs); the app talks to Supabase
 * over HTTP with the keys below.
 */
import "server-only";

import { z } from "zod";

import { requireSupabaseEnv } from "./public";
import {
  blankToUndefined,
  invalidVariables,
  isBrowserSafeKey,
  isSecretKey,
  missingVariables,
  supabaseKeyKind,
} from "./shared";

const secretKey = z.string().superRefine((key, ctx) => {
  const kind = supabaseKeyKind(key);
  if (isSecretKey(kind)) return;
  ctx.addIssue({
    code: "custom",
    message: isBrowserSafeKey(kind)
      ? "holds a public key. Use the secret key (sb_secret_...) or the legacy service_role key."
      : "is not a Supabase secret key (sb_secret_...) or legacy service_role key.",
  });
});

const serverEnvSchema = z.object({ SUPABASE_SERVICE_ROLE_KEY: secretKey });

export type ServiceRoleEnv = { url: string; serviceRoleKey: string };

/**
 * Settings for the service-role client, which bypasses Row Level Security.
 * Only background jobs that act for no particular user should need it.
 */
export function requireServiceRoleEnv(): ServiceRoleEnv {
  const { url } = requireSupabaseEnv();
  const raw = blankToUndefined(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!raw) throw missingVariables(["SUPABASE_SERVICE_ROLE_KEY"]);

  const parsed = serverEnvSchema.safeParse({ SUPABASE_SERVICE_ROLE_KEY: raw });
  if (!parsed.success) throw invalidVariables(parsed.error);
  return { url, serviceRoleKey: parsed.data.SUPABASE_SERVICE_ROLE_KEY };
}

/** True when the service-role client can be created (both variables set and valid). */
export function hasServiceRoleEnv(): boolean {
  try {
    requireServiceRoleEnv();
    return true;
  } catch {
    return false;
  }
}

/**
 * Bearer secret for the scheduled worker route (`/api/jobs/enrichment`).
 * The route treats a missing or too-short value as "not configured".
 */
export function getCronSecret(): string | undefined {
  return blankToUndefined(process.env.CRON_SECRET);
}

/**
 * TEST ONLY: `name.test:port` hosts the enrichment fetcher may reach on
 * 127.0.0.1 (the E2E fixture site). Always ignored on Vercel.
 */
export function getEnrichmentTestHosts(): string | undefined {
  if (process.env.VERCEL) return undefined;
  return blankToUndefined(process.env.ENRICHMENT_TEST_HOSTS);
}
