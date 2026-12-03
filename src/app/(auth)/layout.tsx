import type * as React from "react";

import { AuthFrame } from "@/components/auth/auth-frame";

/** Sign-in, sign-up and password screens. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthFrame showcase>{children}</AuthFrame>;
}
