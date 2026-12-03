import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = { title: "Queue" };

export default function QueuePage() {
  return (
    <PlaceholderPage
      href="/queue"
      tone="sky"
      title="Your queue is clear"
      description="Add links you plan to get to next, in the order you'll read them."
    />
  );
}
