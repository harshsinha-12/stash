import { MessageCircle, Mic } from "lucide-react";

import { Badge } from "@/components/ui/badge";

export const ASK_EXAMPLES = [
  "What did I save about RAG evaluation?",
  "Find a 15-minute read on distributed systems",
  "Build a reading roadmap from my saved courses",
] as const;

/** Non-functional preview of Ask Stash. No input, no microphone request. */
export function AskStashModes() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {[
        {
          icon: MessageCircle,
          title: "Chat",
          body: "Type a question and get answers that link back to the sources you saved.",
        },
        {
          icon: Mic,
          title: "Voice",
          body: "Talk through your library hands-free. Stash won't ask for microphone access until this launches.",
        },
      ].map(({ icon: Icon, title, body }) => (
        <div key={title} className="rounded-lg border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-base font-semibold tracking-[-0.015em]">
              <Icon className="size-4 text-lilac-ink" strokeWidth={1.75} aria-hidden="true" />
              {title}
            </span>
            <Badge tone="lilac">Coming soon</Badge>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{body}</p>
        </div>
      ))}
    </div>
  );
}
