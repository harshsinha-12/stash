import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = { title: "Archive" };

export default function ArchivePage() {
  return (
    <PlaceholderPage
      href="/archive"
      tone="sky"
      title="Archive is empty"
      description="Archived links stay searchable without crowding your library."
    />
  );
}
