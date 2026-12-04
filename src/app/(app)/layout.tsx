import type * as React from "react";

import { AppShell } from "@/components/shell/app-shell";
import { requireOnboardedUser } from "@/lib/auth/session";

/**
 * Every app page needs a verified session and a finished profile. The proxy
 * already bounces signed-out visitors; this server-side check is the real
 * gate and also sends new accounts through onboarding.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireOnboardedUser();
  return (
    <AppShell account={{ username: profile.username, email: user.email }}>{children}</AppShell>
  );
}
