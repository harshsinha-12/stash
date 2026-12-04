import { BookOpen, Bookmark, CircleCheck, CircleDashed, Hourglass, Layers } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ASK_EXAMPLES } from "@/components/ask-stash-teaser";
import { CaptureWorkspace } from "@/components/capture/capture-workspace";
import { EmptyState } from "@/components/empty-state";
import { Panel } from "@/components/panel";
import { StatGrid, StatTile } from "@/components/stat-tile";
import { Badge } from "@/components/ui/badge";
import { getLibraryCounts, listRecentResources, type LibraryCounts } from "@/lib/capture/service";
import type { ResourceCard } from "@/lib/capture/types";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { captureAction, retryEnrichmentAction, updateResourceAction } from "./actions";

export const metadata: Metadata = { title: "Dashboard" };

/** Leaves time for the metadata fetch that runs after a save (see actions.ts). */
export const maxDuration = 60;

const EMPTY_COUNTS: LibraryCounts = { saved: 0, toExplore: 0, inProgress: 0, completed: 0 };

async function loadDashboard(): Promise<{ recent: ResourceCard[]; counts: LibraryCounts }> {
  // Without a session (or without a configured backend, e.g. at build time) the
  // layout redirects to sign-in; there is nothing to load. Cached per request.
  if (!(await getCurrentUser())) return { recent: [], counts: EMPTY_COUNTS };
  const supabase = await createClient();
  const [recent, counts] = await Promise.allSettled([
    listRecentResources(supabase, 12),
    getLibraryCounts(supabase),
  ]);
  for (const result of [recent, counts]) {
    if (result.status === "rejected") console.error("dashboard.load_failed", String(result.reason));
  }
  return {
    recent: recent.status === "fulfilled" ? recent.value : [],
    counts: counts.status === "fulfilled" ? counts.value : EMPTY_COUNTS,
  };
}

export default async function DashboardPage() {
  const { recent, counts } = await loadDashboard();
  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="dashboard-title" className="md:pt-4">
        <h1 id="dashboard-title" className="text-4xl font-semibold tracking-[-0.04em]">
          Stay curious.
        </h1>
        <p className="mt-2 text-base text-muted-foreground">Save anything worth coming back to.</p>
        <CaptureWorkspace
          className="mt-6"
          initialCards={recent}
          actions={{
            capture: captureAction,
            retry: retryEnrichmentAction,
            update: updateResourceAction,
          }}
        />
      </section>

      <section aria-label="Library at a glance">
        <StatGrid>
          <StatTile label="Saved" value={counts.saved} icon={Bookmark} tone="lilac" />
          <StatTile label="To explore" value={counts.toExplore} icon={Hourglass} tone="peach" />
          <StatTile label="In progress" value={counts.inProgress} icon={CircleDashed} tone="sky" />
          <StatTile label="Completed" value={counts.completed} icon={CircleCheck} tone="mint" />
        </StatGrid>
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Pick up where you left off" className="lg:col-span-2">
          <EmptyState
            size="compact"
            tone="sky"
            icon={BookOpen}
            title="Nothing in progress"
            description="Articles, videos and courses you've started will wait for you here."
            className="flex-1"
          />
        </Panel>

        <Panel title="Forgotten corner" tone="peach">
          <p className="text-sm text-muted-foreground">
            Links you saved and never opened resurface here after a few weeks, so good finds
            don&apos;t get lost.
          </p>
          <p className="mt-auto pt-6 text-sm font-medium text-peach-ink">
            Nothing to resurface yet
          </p>
        </Panel>

        <Panel title="Collections" className="lg:col-span-2">
          <EmptyState
            size="compact"
            tone="lilac"
            icon={Layers}
            title="No collections yet"
            description="Group related links into shelves you can keep private or share later."
            className="flex-1"
          />
        </Panel>

        <Panel
          title="Ask Stash"
          tone="lilac"
          meta={
            <Badge tone="lilac" className="bg-card dark:bg-lilac/15">
              Coming soon
            </Badge>
          }
        >
          <p className="text-sm text-muted-foreground">
            Ask questions across everything you&apos;ve saved, by chat or voice.
          </p>
          <p className="mt-4 rounded-md bg-card px-3 py-2.5 text-sm text-foreground shadow-xs dark:bg-background/40">
            &ldquo;{ASK_EXAMPLES[0]}&rdquo;
          </p>
          <Link
            href="/ask"
            className="mt-auto self-start pt-5 text-sm font-medium text-lilac-ink underline decoration-lilac-ink/30 underline-offset-4 transition-colors duration-150 hover:decoration-lilac-ink"
          >
            Preview Ask Stash
          </Link>
        </Panel>
      </div>
    </div>
  );
}
