import { getResourceCards } from "@/lib/capture/service";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/resources?ids=a,b,c — the current cards for up to 50 of the
 * signed-in person's links. Used by the capture view to refresh cards while
 * their metadata is fetched (a GET, not a Server Action, so polling never
 * queues behind other actions). RLS limits results to the caller's rows.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Sign in to see your links." }, { status: 401 });
  }

  const raw = new URL(request.url).searchParams.get("ids") ?? "";
  const ids = [
    ...new Set(
      raw
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];
  if (ids.length === 0 || ids.length > 50) {
    return Response.json({ error: "Pass between 1 and 50 ids." }, { status: 400 });
  }

  try {
    const supabase = await createClient();
    const cards = await getResourceCards(supabase, ids);
    return Response.json({ cards }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    console.error("resources.load_failed", { error: String(error) });
    return Response.json({ error: "Couldn't load your links." }, { status: 500 });
  }
}
