import type * as React from "react";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { getNavItem } from "@/lib/navigation";
import type { Tone } from "@/lib/tones";

/** A core route that has no data yet: page header plus a friendly empty state. */
export function PlaceholderPage({
  href,
  title,
  description,
  tone,
  action,
}: {
  href: string;
  title: string;
  description: string;
  tone: Tone;
  action?: React.ReactNode;
}) {
  const item = getNavItem(href);
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <EmptyState
        icon={item.icon}
        title={title}
        description={description}
        tone={tone}
        action={action}
      />
    </>
  );
}
