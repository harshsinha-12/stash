import type { Metadata } from "next";
import type * as React from "react";

import { ExternalLink } from "@/components/external-link";
import { PageHeader } from "@/components/page-header";
import { ThemeSelector } from "@/components/theme-selector";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Appearance and account preferences." />
      <div className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card shadow-xs">
        <SettingsRow
          title="Theme"
          description="Match your system or pick a look. Saved on this device."
        >
          <ThemeSelector />
        </SettingsRow>
        <SettingsRow
          title="Account"
          description="Sign-in, export and deletion appear here once accounts are available."
        >
          <p className="text-sm text-subtle-foreground">Not signed in</p>
        </SettingsRow>
        <SettingsRow title="About" description="What Stash is becoming and how it's built.">
          <ExternalLink
            href="https://github.com/harshsinha-12/stash/blob/main/docs/PRODUCT_PLAN.md"
            className="text-sm"
          >
            Read the product plan
          </ExternalLink>
        </SettingsRow>
      </div>
    </>
  );
}

function SettingsRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 p-5 md:grid-cols-[minmax(0,240px)_1fr] md:gap-8 md:p-6">
      <div>
        <h2 className="text-sm font-semibold tracking-[-0.01em]">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex items-center">{children}</div>
    </section>
  );
}
