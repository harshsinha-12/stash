import type { Metadata } from "next";
import Link from "next/link";

import { AuthHeader, textLinkClassName } from "@/components/auth/auth-parts";
import { EmailAuth } from "@/components/auth/email-auth";
import { Alert } from "@/components/ui/alert";
import { authBanner } from "@/lib/auth/messages";
import { HOME_PATH, SIGNUP_PATH, safeNextPath, withNext } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  const banner = authBanner({ error: params.error, notice: params.notice });

  return (
    <EmailAuth
      intent="signin"
      next={next === HOME_PATH ? undefined : next}
      header={
        <AuthHeader title="Welcome back" description="Sign in to pick up where you left off." />
      }
      banner={
        banner ? (
          <Alert tone={banner.tone} className="mb-6">
            {banner.message}
          </Alert>
        ) : null
      }
      footer={
        <p className="mt-8 text-sm text-muted-foreground">
          New to Stash?{" "}
          <Link href={withNext(SIGNUP_PATH, next)} className={textLinkClassName}>
            Create an account
          </Link>
        </p>
      }
    />
  );
}
