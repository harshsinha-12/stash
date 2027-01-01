import { getResourceCards } from "@/lib/capture/service";
import { MAX_LINKS_PER_CAPTURE } from "@/lib/capture/url";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/resources?ids=a,b,c returns the current cards for up to 50 (MAX_LINKS_PER_CAPTURE) of the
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
  if (ids.length === 0 || ids.length > MAX_LINKS_PER_CAPTURE) {
    return Response.json(
      { error: `Pass between 1 and ${MAX_LINKS_PER_CAPTURE} ids.` },
      { status: 400 },
    );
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
