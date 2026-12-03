import Link from "next/link";

import { LogoMark } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <LogoMark className="size-8" />
      <h1 className="mt-6 text-2xl font-semibold tracking-[-0.025em]">
        This page isn&apos;t in your stash
      </h1>
      <p className="mt-2 max-w-sm text-base text-muted-foreground">
        The link may be old or mistyped. Head back to your dashboard to keep exploring.
      </p>
      <Button asChild variant="primary" className="mt-8">
        <Link href="/dashboard">Go to dashboard</Link>
      </Button>
    </main>
  );
}
