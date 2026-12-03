import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = { title: "Rediscover" };

export default function RediscoverPage() {
  return (
    <PlaceholderPage
      href="/rediscover"
      tone="peach"
      title="Nothing to rediscover yet"
      description="Links you saved but haven't opened in a while will resurface here."
    />
  );
}
