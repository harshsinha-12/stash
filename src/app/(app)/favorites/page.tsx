import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = { title: "Favorites" };

export default function FavoritesPage() {
  return (
    <PlaceholderPage
      href="/favorites"
      tone="peach"
      title="No favorites yet"
      description="Star the links you'll want again and they'll gather here."
    />
  );
}
