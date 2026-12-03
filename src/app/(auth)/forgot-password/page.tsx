import type { Metadata } from "next";

import { AuthHeader } from "@/components/auth/auth-parts";
import { ForgotPasswordForm } from "@/components/auth/password-forms";
import { Alert } from "@/components/ui/alert";
import { authBanner } from "@/lib/auth/messages";

export const metadata: Metadata = { title: "Reset your password" };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const params = await searchParams;
  const banner = authBanner({ error: params.error, notice: params.notice });

  return (
    <ForgotPasswordForm
      header={
        <AuthHeader
          title="Reset your password"
          description="Enter your email and we'll send you a link to choose a new one."
        />
      }
      banner={
        banner ? (
          <Alert tone={banner.tone} className="mb-6">
            {banner.message}
          </Alert>
        ) : null
      }
    />
  );
}
