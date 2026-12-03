import type { Metadata } from "next";
import Link from "next/link";

import { PlaceholderPage } from "@/components/placeholder-page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Library" };

export default function LibraryPage() {
  return (
    <PlaceholderPage
      href="/library"
      tone="lilac"
      title="Your library is empty"
      description="Every link you save lands here, ready to search, filter and sort."
      action={
        <Button asChild variant="secondary">
          <Link href="/dashboard">Save a link</Link>
        </Button>
      }
    />
  );
}
