import { verifyCronRequest } from "@/lib/enrichment/cron-auth";
import { runEnrichment } from "@/lib/enrichment/run";
import { hasServiceRoleEnv } from "@/lib/env/server";

/**
 * Enrichment worker endpoint. Called every minute by Supabase Cron (pg_net)
 * and by the local drain script, always with `Authorization: Bearer
 * <CRON_SECRET>`. GET is accepted too so Vercel Cron can call it.
 */
export const maxDuration = 60;

async function handle(request: Request) {
  const auth = verifyCronRequest(request.headers);
  if (auth === "not_configured") {
    return Response.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  }
  if (auth !== "ok") {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!hasServiceRoleEnv()) {
    return Response.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
      { status: 503 },
    );
  }

  try {
    const summary = await runEnrichment({ batchSize: 8, budgetMs: 25_000 });
    return Response.json(summary, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("enrichment.route_failed", { error: String(error) });
    return Response.json({ error: "Worker run failed." }, { status: 500 });
  }
}

export const POST = handle;
export const GET = handle;
