import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = { title: "Reminders" };

export default function RemindersPage() {
  return (
    <PlaceholderPage
      href="/reminders"
      tone="sky"
      title="No reminders set"
      description="Pick a link and a time, and Stash will nudge you to come back to it."
    />
  );
}
