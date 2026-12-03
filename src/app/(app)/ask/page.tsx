import type { Metadata } from "next";

import { ASK_EXAMPLES, AskStashModes } from "@/components/ask-stash-teaser";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Ask Stash" };

export default function AskPage() {
  return (
    <>
      <PageHeader
        title="Ask Stash"
        badge={<Badge tone="lilac">Coming soon</Badge>}
        description="Ask questions across everything you've saved. Answers will cite the links they come from, and say so when your library doesn't have enough to go on."
      />
      <AskStashModes />
      <section aria-labelledby="ask-examples" className="mt-10">
        <h2 id="ask-examples" className="text-base font-semibold tracking-[-0.015em]">
          Questions you&apos;ll be able to ask
        </h2>
        <ul className="mt-4 flex flex-col divide-y divide-border rounded-lg border border-border bg-card shadow-xs">
          {ASK_EXAMPLES.map((example) => (
            <li key={example} className="px-5 py-3.5 text-sm text-muted-foreground">
              &ldquo;{example}&rdquo;
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
