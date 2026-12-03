import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = { title: "Collections" };

export default function CollectionsPage() {
  return (
    <PlaceholderPage
      href="/collections"
      tone="lilac"
      title="No collections yet"
      description="Group related links into shelves, like AI and LLMs or design inspiration."
    />
  );
}
