import type { Metadata } from "next";
import Link from "next/link";

import { AuthHeader, textLinkClassName } from "@/components/auth/auth-parts";
import { EmailAuth } from "@/components/auth/email-auth";
import { Alert } from "@/components/ui/alert";
import { authBanner } from "@/lib/auth/messages";
import { HOME_PATH, LOGIN_PATH, safeNextPath, withNext } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  const banner = authBanner({ error: params.error, notice: params.notice });

  return (
    <EmailAuth
      intent="signup"
      next={next === HOME_PATH ? undefined : next}
      header={
        <AuthHeader
          title="Create your stash"
          description="A calm home for everything worth coming back to."
        />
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
          Already have an account?{" "}
          <Link href={withNext(LOGIN_PATH, next)} className={textLinkClassName}>
            Sign in
          </Link>
        </p>
      }
    />
  );
}
