/**
 * Guard for scripts that write to the hosted Stash database. DATABASE_URL must
 * point at the Stash project; any other project (or a typo) is refused before
 * the Supabase CLI connects. Messages never include the password.
 *
 * The project ref is public (it is the subdomain of the project URL).
 */
export const STASH_PROJECT_REF = "dobjhkwhlberfdwhzrir";

const REF = "[a-z0-9]{20}";
const POOLER_USER = new RegExp(`^postgres\\.(${REF})$`);
const DIRECT_HOST = new RegExp(`^db\\.(${REF})\\.supabase\\.co$`);
const SESSION_POOLER_PORT = "5432";
const TRANSACTION_POOLER_PORT = "6543";

/**
 * @param {string | undefined} raw
 * @param {string} [expectedRef]
 * @returns {{ ok: true, ref: string, host: string, port: string, warnings: string[] }
 *   | { ok: false, reason: string }}
 */
export function checkStashDatabaseUrl(raw, expectedRef = STASH_PROJECT_REF) {
  const value = raw?.trim();
  if (!value) {
    return {
      ok: false,
      reason:
        "DATABASE_URL is not set. Add the Stash Session pooler URL to .env.local (see .env.example).",
    };
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: "DATABASE_URL is not a valid postgresql:// URL." };
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    return { ok: false, reason: "DATABASE_URL must start with postgresql://." };
  }

  const host = url.hostname.toLowerCase();
  const port = url.port || SESSION_POOLER_PORT;
  const user = decodeURIComponent(url.username);
  const isPooler = host.endsWith(".pooler.supabase.com");
  const ref = isPooler ? user.match(POOLER_USER)?.[1] : host.match(DIRECT_HOST)?.[1];

  if (!ref) {
    return {
      ok: false,
      reason:
        "DATABASE_URL is not a Supabase connection string (expected user postgres.<ref> on *.pooler.supabase.com).",
    };
  }
  if (ref !== expectedRef) {
    return {
      ok: false,
      reason: `DATABASE_URL points to Supabase project ${ref}, not Stash (${expectedRef}). Refusing to touch another project.`,
    };
  }
  if (isPooler && port === TRANSACTION_POOLER_PORT) {
    return {
      ok: false,
      reason: `DATABASE_URL uses the Transaction pooler (port ${TRANSACTION_POOLER_PORT}). Migrations need the Session pooler (port ${SESSION_POOLER_PORT}).`,
    };
  }

  const warnings = isPooler
    ? []
    : [
        "DATABASE_URL uses the direct host, which is IPv6-only. If the connection fails, use the Session pooler URL.",
      ];
  return { ok: true, ref, host, port, warnings };
}
