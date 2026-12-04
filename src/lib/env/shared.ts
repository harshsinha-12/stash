/**
 * Helpers shared by the public and server env modules. Nothing here reads
 * `process.env`, and error messages name variables but never echo values.
 */
import type { z } from "zod";

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

/** Unset and blank values both count as "not set". */
export function blankToUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function missingVariables(names: readonly string[], hint?: string): EnvError {
  const list = names.join(" and ");
  const verb = names.length === 1 ? "is" : "are";
  return new EnvError(
    `${list} ${verb} not set. ${hint ?? "Copy .env.example to .env.local and fill it in."}`,
  );
}

export function invalidVariables(error: z.ZodError): EnvError {
  const lines = error.issues.map((issue) => `  - ${issue.path.join(".")} ${issue.message}`);
  return new EnvError(`Invalid environment variables:\n${lines.join("\n")}`);
}

/**
 * Which kind of Supabase API key a value is. New projects issue
 * `sb_publishable_...` and `sb_secret_...` keys; older ones issue JWTs whose
 * `role` claim is `anon` or `service_role`. Both generations are accepted.
 */
export type SupabaseKeyKind = "publishable" | "secret" | "anon" | "service_role" | "unknown";

export function supabaseKeyKind(key: string): SupabaseKeyKind {
  if (key.startsWith("sb_publishable_")) return "publishable";
  if (key.startsWith("sb_secret_")) return "secret";

  const [header, payload, signature, ...rest] = key.split(".");
  if (!header || !payload || !signature || rest.length > 0) return "unknown";
  const role = jwtRole(payload);
  if (role === "anon") return "anon";
  if (role === "service_role") return "service_role";
  return "unknown";
}

export function isBrowserSafeKey(kind: SupabaseKeyKind): boolean {
  return kind === "publishable" || kind === "anon";
}

export function isSecretKey(kind: SupabaseKeyKind): boolean {
  return kind === "secret" || kind === "service_role";
}

function jwtRole(payloadSegment: string): string | null {
  try {
    const base64 = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload: unknown = JSON.parse(atob(padded));
    if (typeof payload !== "object" || payload === null || !("role" in payload)) return null;
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}
