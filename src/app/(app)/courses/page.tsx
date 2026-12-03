import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/placeholder-page";

export const metadata: Metadata = { title: "Courses" };

export default function CoursesPage() {
  return (
    <PlaceholderPage
      href="/courses"
      tone="mint"
      title="No courses yet"
      description="Save a course to track its modules, your progress and where you left off."
    />
  );
}
