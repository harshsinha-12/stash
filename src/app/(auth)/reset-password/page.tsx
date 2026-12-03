import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { AuthHeader } from "@/components/auth/auth-parts";
import { ResetPasswordForm } from "@/components/auth/password-forms";
import { Button } from "@/components/ui/button";
import { FORGOT_PASSWORD_PATH } from "@/lib/auth/routes";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Choose a new password" };

/**
 * Reached from a password-recovery link, which signs the user in for this
 * step. Without that session the link has expired or was already used.
 */
export default async function ResetPasswordPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div>
        <span className="flex size-11 items-center justify-center rounded-lg bg-peach text-peach-ink dark:bg-peach/15">
          <KeyRound className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <AuthHeader
          className="mt-6"
          title="This link has expired"
          description="Reset links work once and expire after a while. Request a fresh one to continue."
        />
        <Button asChild variant="primary" size="lg" className="w-full">
          <Link href={FORGOT_PASSWORD_PATH}>Request a new link</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <AuthHeader
        title="Choose a new password"
        description={
          user.email ? (
            <>
              For{" "}
              <span className="font-medium [overflow-wrap:anywhere] text-foreground">
                {user.email}
              </span>
              . You&apos;ll stay signed in on this device.
            </>
          ) : (
            "You'll stay signed in on this device."
          )
        }
      />
      <ResetPasswordForm />
    </>
  );
}
