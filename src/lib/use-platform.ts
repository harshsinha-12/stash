"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

function isApplePlatform() {
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/** "⌘" on Apple platforms, "Ctrl" elsewhere. Server render assumes "⌘". */
export function useModifierKeyLabel() {
  return useSyncExternalStore(
    noopSubscribe,
    () => (isApplePlatform() ? "⌘" : "Ctrl"),
    () => "⌘",
  );
}
