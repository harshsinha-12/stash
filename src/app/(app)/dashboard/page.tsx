import { BookOpen, Bookmark, CircleCheck, CircleDashed, Hourglass, Layers } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ASK_EXAMPLES } from "@/components/ask-stash-teaser";
import { CaptureBar } from "@/components/dashboard/capture-bar";
import { EmptyState } from "@/components/empty-state";
import { Panel } from "@/components/panel";
import { StatGrid, StatTile } from "@/components/stat-tile";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="dashboard-title" className="md:pt-4">
        <h1 id="dashboard-title" className="text-4xl font-semibold tracking-[-0.04em]">
          Stay curious.
        </h1>
        <p className="mt-2 text-base text-muted-foreground">Save anything worth coming back to.</p>
        <CaptureBar className="mt-6 max-w-2xl" />
      </section>

      <section aria-label="Library at a glance">
        <StatGrid>
          <StatTile label="Saved" value={0} icon={Bookmark} tone="lilac" />
          <StatTile label="To explore" value={0} icon={Hourglass} tone="peach" />
          <StatTile label="In progress" value={0} icon={CircleDashed} tone="sky" />
          <StatTile label="Completed" value={0} icon={CircleCheck} tone="mint" />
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
