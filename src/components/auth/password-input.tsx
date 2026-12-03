"use client";

import { Eye, EyeOff } from "lucide-react";
import * as React from "react";

import { InputGroup } from "@/components/ui/input";

/** Password field with a show/hide toggle that keeps focus in the input. */
export function PasswordInput(props: Omit<React.ComponentProps<"input">, "type" | "prefix">) {
  const [visible, setVisible] = React.useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <InputGroup
      {...props}
      type={visible ? "text" : "password"}
      spellCheck={false}
      autoCapitalize="none"
      suffix={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          onMouseDown={(event) => event.preventDefault()}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="inline-flex size-7 items-center justify-center rounded-sm text-subtle-foreground transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground"
        >
          <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      }
    />
  );
}
