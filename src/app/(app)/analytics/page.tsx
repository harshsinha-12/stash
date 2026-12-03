import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <PlaceholderPage
      href="/analytics"
      tone="mint"
      title="Not enough activity yet"
      description="Saves, completions and reading interests show up once you start finishing things."
    />
  );
}
