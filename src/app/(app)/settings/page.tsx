import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import type * as React from "react";

import { signOut } from "@/app/(auth)/actions";
import { ExternalLink } from "@/components/external-link";
import { PageHeader } from "@/components/page-header";
import { TimeZoneSettingsForm, UsernameSettingsForm } from "@/components/profile/account-settings";
import { ThemeSelector } from "@/components/theme-selector";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireOnboardedUser } from "@/lib/auth/session";
import { listTimeZones } from "@/lib/time-zones";

export const metadata: Metadata = { title: "Settings" };

const PROVIDER_LABELS: Record<string, string> = {
  email: "Email",
  google: "Google",
  github: "GitHub",
};

export default async function SettingsPage() {
  const { user, profile } = await requireOnboardedUser("/settings");
  const providers = user.providers.length > 0 ? user.providers : ["email"];

  return (
    <>
      <PageHeader title="Settings" description="Your account, profile and appearance." />

      <div className="flex flex-col gap-8">
        <SettingsGroup id="account" title="Account">
          <SettingsRow
            title="Signed in as"
            description="The email you sign in with. Only you can see it."
          >
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {user.email ?? "No email on this account"}
                </p>
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {providers.map((provider) => (
                    <Badge key={provider} tone="neutral">
                      {PROVIDER_LABELS[provider] ?? provider}
                    </Badge>
                  ))}
                </p>
              </div>
              <form action={signOut}>
                <Button type="submit" variant="secondary" size="md">
                  <LogOut strokeWidth={1.75} aria-hidden="true" />
                  Sign out
                </Button>
              </form>
            </div>
          </SettingsRow>
          <SettingsRow
            title="Username"
            description="How you appear on shelves you choose to share."
            labelFor="settings-username"
          >
            <UsernameSettingsForm username={profile.username} />
          </SettingsRow>
          <SettingsRow
            title="Time zone"
            description="Reminders and your weekly digest follow this time zone."
            labelFor="settings-timezone"
          >
            <TimeZoneSettingsForm
              timeZone={profile.timezone}
              options={listTimeZones([profile.timezone])}
            />
          </SettingsRow>
        </SettingsGroup>

        <SettingsGroup id="preferences" title="Preferences">
          <SettingsRow
            title="Theme"
            description="Match your system or pick a look. Saved on this device."
          >
            <ThemeSelector />
          </SettingsRow>
          <SettingsRow title="About" description="What Stash is becoming and how it's built.">
            <ExternalLink
              href="https://github.com/harshsinha-12/stash/blob/main/docs/PRODUCT_PLAN.md"
              className="text-sm"
            >
              Read the product plan
            </ExternalLink>
          </SettingsRow>
        </SettingsGroup>
      </div>
    </>
  );
}

function SettingsGroup({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20">
      <h2
        id={`${id}-title`}
        className="mb-3 px-1 text-sm font-semibold tracking-[-0.01em] text-muted-foreground"
      >
        {title}
      </h2>
      <div className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card shadow-xs">
        {children}
      </div>
    </section>
  );
}

function SettingsRow({
  title,
  description,
  labelFor,
  children,
}: {
  title: string;
  description: string;
  /** Id of the row's control, so the title labels it. */
  labelFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-4 p-5 md:grid-cols-[minmax(0,240px)_1fr] md:gap-8 md:p-6">
      <div>
        <h3 className="text-sm font-semibold tracking-[-0.01em]">
          {labelFor ? <label htmlFor={labelFor}>{title}</label> : title}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex min-w-0 items-start md:items-center">{children}</div>
    </div>
  );
}
