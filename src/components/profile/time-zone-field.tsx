"use client";

import { ChevronDown } from "lucide-react";
import * as React from "react";

import {
  canonicalTimeZone,
  detectTimeZone,
  timeZoneCity,
  type TimeZoneOption,
} from "@/lib/time-zones";
import { cn } from "@/lib/utils";

const noopSubscribe = () => () => {};

function subscribeMinute(onChange: () => void) {
  const id = window.setInterval(onChange, 15_000);
  return () => window.clearInterval(id);
}

/** Current minute as a number, so the preview clock re-renders once a minute. */
function useMinute(): number | null {
  return React.useSyncExternalStore(
    subscribeMinute,
    () => Math.floor(Date.now() / 60_000),
    () => null,
  );
}

/**
 * Native select of IANA zones (a native picker is the most usable control
 * for ~420 options, especially on phones). With `preferDetected`, the
 * browser's zone is used until the user picks one. A live clock confirms
 * the choice.
 */
export function TimeZoneField({
  id,
  name = "timezone",
  options,
  defaultValue,
  preferDetected = false,
  invalid,
  describedBy,
  onValueChange,
}: {
  id: string;
  name?: string;
  options: TimeZoneOption[];
  defaultValue: string;
  preferDetected?: boolean;
  invalid?: boolean;
  describedBy?: string;
  onValueChange?: (value: string) => void;
}) {
  // The browser's zone is only known on the client; the server renders the default.
  const detected = React.useSyncExternalStore(noopSubscribe, detectTimeZone, () => null);
  const [picked, setPicked] = React.useState<string | null>(null);
  const value = picked ?? (preferDetected ? detected : null) ?? canonicalTimeZone(defaultValue);
  const minute = useMinute();

  const grouped = React.useMemo(() => {
    const list = options.some((option) => option.value === value)
      ? options
      : [...options, { value, label: timeZoneCity(value), group: value.split("/")[0] ?? "" }];
    const groups = new Map<string, TimeZoneOption[]>();
    for (const option of list) {
      const bucket = groups.get(option.group) ?? [];
      bucket.push(option);
      groups.set(option.group, bucket);
    }
    return [...groups.entries()];
  }, [options, value]);

  const localTime =
    minute === null
      ? null
      : new Intl.DateTimeFormat("en-US", {
          timeZone: value,
          hour: "numeric",
          minute: "2-digit",
          weekday: "short",
        }).format(new Date(minute * 60_000));

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative">
        <select
          id={id}
          name={name}
          value={value}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => {
            setPicked(event.target.value);
            onValueChange?.(event.target.value);
          }}
          className={cn(
            "h-10 w-full min-w-0 appearance-none rounded-md border border-input bg-card pr-9 pl-3 text-base text-foreground shadow-xs md:text-sm",
            "transition-[border-color,box-shadow] duration-150 ease-out hover:border-border-strong",
            "outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/15 focus-visible:outline-none",
            "aria-[invalid=true]:border-destructive/60",
          )}
        >
          {grouped.map(([group, zones]) =>
            group ? (
              <optgroup key={group} label={group}>
                {zones.map((zone) => (
                  <option key={zone.value} value={zone.value}>
                    {zone.label}
                  </option>
                ))}
              </optgroup>
            ) : (
              zones.map((zone) => (
                <option key={zone.value} value={zone.value}>
                  {zone.label}
                </option>
              ))
            ),
          )}
        </select>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.75}
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-subtle-foreground"
        />
      </div>
      <p className="min-h-5 text-sm text-muted-foreground" aria-live="polite">
        {localTime ? (
          <>
            It&apos;s <span className="font-medium text-foreground tabular-nums">{localTime}</span>{" "}
            in {timeZoneCity(value)}
            {preferDetected && !picked && detected === value ? " · detected from this device" : ""}.
          </>
        ) : (
          " "
        )}
      </p>
    </div>
  );
}
