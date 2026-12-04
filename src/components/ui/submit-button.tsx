"use client";

import { LoaderCircle } from "lucide-react";
import type * as React from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Submit button that shows progress while its form's action runs. Pass
 * `name`/`value` to tell several submit buttons in one form apart.
 */
export function SubmitButton({
  children,
  pendingLabel,
  className,
  variant = "primary",
  name,
  value,
  disabled,
  icon,
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  className?: string;
  variant?: "primary" | "secondary";
  name?: string;
  value?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
}) {
  const { pending, data } = useFormStatus();
  const isThisButton = pending && (!name || data?.get(name) === value);
  return (
    <Button
      type="submit"
      variant={variant}
      size="lg"
      name={name}
      value={value}
      disabled={disabled || pending}
      aria-busy={isThisButton || undefined}
      className={cn("w-full", className)}
    >
      {isThisButton ? (
        <LoaderCircle className="animate-spin" strokeWidth={2} aria-hidden="true" />
      ) : (
        icon
      )}
      {isThisButton && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
