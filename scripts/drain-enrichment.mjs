#!/usr/bin/env node
// Drains the enrichment queue in local development by calling the protected
// worker route until no job is due. Run with the app running (`npm run dev`):
//
//   npm run jobs:drain                      # uses CRON_SECRET from .env.local
//   SITE_URL=http://localhost:3001 npm run jobs:drain
//   npm run jobs:drain -- --watch           # keep polling every 5 seconds
//
// Production does not need this: Supabase Cron calls the same route every minute.

const siteUrl = (
  process.env.SITE_URL ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  "http://localhost:3000"
).replace(/\/$/, "");
const secret = process.env.CRON_SECRET?.trim();
const watch = process.argv.includes("--watch");

if (!secret) {
  console.error("CRON_SECRET is not set. Add it to .env.local (e.g. `openssl rand -hex 32`).");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function runOnce() {
  const response = await fetch(`${siteUrl}/api/jobs/enrichment`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${response.status} ${body.error ?? response.statusText}`);
  return body;
}

let total = 0;
for (;;) {
  let summary;
  try {
    summary = await runOnce();
  } catch (error) {
    console.error(`Worker call failed: ${error.message}`);
    process.exit(1);
  }
  total += summary.claimed;
  if (summary.claimed > 0) {
    console.log(
      `claimed ${summary.claimed}: ${summary.succeeded} enriched, ${summary.retrying} retrying, ${summary.failed} failed, ${summary.lost} lost`,
    );
    continue;
  }
  if (!watch) break;
  await sleep(5_000);
}
console.log(total ? `Done. Processed ${total} job(s).` : "No enrichment jobs are due.");
