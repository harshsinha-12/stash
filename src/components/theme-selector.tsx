"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { RadioGroup } from "radix-ui";
import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

const noopSubscribe = () => () => {};

/** Light / dark / system preference, stored on this device. */
export function ThemeSelector() {
  const { theme, setTheme } = useTheme();
  // The stored theme is only known in the browser; render unselected on the server.
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  return (
    <RadioGroup.Root
      aria-label="Theme"
      value={mounted ? (theme ?? "system") : ""}
      onValueChange={setTheme}
      className="grid w-full max-w-sm grid-cols-3 gap-2"
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <RadioGroup.Item
          key={value}
          value={value}
          className={cn(
            "flex h-10 items-center justify-center gap-2 rounded-md border border-border bg-card text-sm font-medium text-muted-foreground shadow-xs",
            "transition-colors duration-150 hover:border-border-strong hover:text-foreground",
            "data-[state=checked]:border-brand/50 data-[state=checked]:bg-lilac-soft data-[state=checked]:text-foreground data-[state=checked]:[&_svg]:text-lilac-ink",
          )}
        >
          <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
          {label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
