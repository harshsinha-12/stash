#!/usr/bin/env node
/**
 * `npm run db:push [-- --dry-run]`: apply supabase/migrations to the hosted
 * Stash database through DATABASE_URL (the Session pooler URL in .env.local).
 *
 * Refuses to run unless DATABASE_URL points at the Stash project, so a URL
 * for another project can never receive these migrations. Extra arguments go
 * to `supabase db push` (for example --dry-run; hosted changes ask for
 * confirmation unless --yes is passed).
 */
import { spawn } from "node:child_process";

import { checkStashDatabaseUrl } from "./stash-db-url.mjs";

const check = checkStashDatabaseUrl(process.env.DATABASE_URL);
if (!check.ok) {
  console.error(`db:push refused: ${check.reason}`);
  process.exit(1);
}
for (const warning of check.warnings) console.warn(`db:push: ${warning}`);
console.log(`db:push: Stash project ${check.ref} via ${check.host}:${check.port}`);

const databaseUrl = process.env.DATABASE_URL.trim();
const child = spawn(
  "supabase",
  ["db", "push", `--remote=${databaseUrl}`, ...process.argv.slice(2)],
  { stdio: "inherit" },
);
child.on("error", (error) => {
  console.error(`db:push: could not start the Supabase CLI (${error.message}). Run it via npm.`);
  process.exit(1);
});
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
