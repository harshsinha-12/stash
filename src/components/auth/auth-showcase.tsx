import { Bookmark, Compass, GraduationCap, Link2, Star } from "lucide-react";
import type * as React from "react";

import { Eyebrow } from "@/components/auth/auth-parts";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

/**
 * Decorative preview of a stash for wide screens: a capture bar and three
 * bento cards with illustrative titles. Hidden from assistive tech; the
 * form column carries all the meaning.
 */
export function AuthShowcase() {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-full flex-col overflow-hidden rounded-xl bg-sidebar px-10 py-10 ring-1 ring-border/70 xl:px-14 xl:py-12 dark:ring-border/50"
    >
      {/* One block, centred while it fits; on short windows it starts at the top and the second
          card row is dropped, so nothing is ever cut off. */}
      <div className="my-auto">
        <Eyebrow tone="lilac">Your internet library</Eyebrow>

        <h2 className="mt-8 max-w-md font-display text-4xl font-semibold tracking-[-0.045em] text-foreground">
          Stay curious.
          <br />
          <span className="text-muted-foreground">Share what you find.</span>
        </h2>
        <p className="mt-4 max-w-sm text-base text-muted-foreground">
          Save articles, courses, papers and repos in seconds. Stash brings them back when you have
          the time.
        </p>

        <div className="mt-10">
          <div className="flex h-11 items-center gap-3 rounded-lg border border-border bg-card pr-2 pl-3.5 shadow-sm">
            <Link2 className="size-4 text-subtle-foreground" strokeWidth={1.75} />
            <span className="flex-1 text-sm text-subtle-foreground">Paste a link to save</span>
            <KbdGroup>
              <Kbd>⌘</Kbd>
              <Kbd>⇧</Kbd>
              <Kbd>V</Kbd>
            </KbdGroup>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3">
            <ShowcaseCard className="col-span-2">
              <div className="flex items-center gap-2">
                <Chip tone="lilac" icon={Bookmark}>
                  Article
                </Chip>
                <span className="text-xs text-muted-foreground">8 min read</span>
                <Star
                  className="ml-auto size-4 fill-peach text-peach-ink dark:fill-peach/40"
                  strokeWidth={1.75}
                />
              </div>
              <p className="mt-3 font-display text-lg font-semibold tracking-[-0.02em]">
                Designing calm software
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Saved yesterday · In your Design shelf
              </p>
            </ShowcaseCard>

            <ShowcaseCard className={SECOND_ROW}>
              <Chip tone="sky" icon={GraduationCap}>
                Course
              </Chip>
              <p className="mt-3 font-display text-base font-semibold tracking-[-0.015em]">
                Postgres, properly
              </p>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-sky-soft dark:bg-sky/10">
                <div className="h-full w-[62%] rounded-full bg-sky-ink/70" />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Module 5 of 8</p>
            </ShowcaseCard>

            <ShowcaseCard className={cn(SECOND_ROW, "bg-peach-soft dark:bg-peach-soft")}>
              <Chip tone="peach" icon={Compass}>
                Rediscover
              </Chip>
              <p className="mt-3 font-display text-base font-semibold tracking-[-0.015em]">
                A field guide to rabbit holes
              </p>
              <p className="mt-2 text-xs text-peach-ink">Saved 3 weeks ago, never opened</p>
            </ShowcaseCard>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Dropped on short windows so the panel never clips a card. */
const SECOND_ROW = "[@media(max-height:799px)]:hidden";

function ShowcaseCard({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-lg border border-border bg-card p-5 shadow-sm", className)}>
      {children}
    </div>
  );
}

function Chip({
  tone,
  icon: Icon,
  children,
}: {
  tone: "lilac" | "sky" | "peach";
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  children: React.ReactNode;
}) {
  const toneClass = {
    lilac: "bg-lilac-soft text-lilac-ink",
    sky: "bg-sky-soft text-sky-ink",
    peach: "bg-peach text-peach-ink dark:bg-peach/15",
  }[tone];
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium",
        toneClass,
      )}
    >
      <Icon className="size-3.5" strokeWidth={1.75} />
      {children}
    </span>
  );
}
