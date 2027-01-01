"use client";

import * as React from "react";

/** True for keys typed into a field, where Cmd/Ctrl+Shift+V must keep its native meaning. */
function isEditable(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function isQuickSaveShortcut(event: KeyboardEvent) {
  return (
    (event.metaKey || event.ctrlKey) &&
    event.shiftKey &&
    !event.altKey &&
    event.key.toLowerCase() === "v"
  );
}

/**
 * Cmd/Ctrl+Shift+V anywhere on the page (outside text fields and dialogs)
 * saves whatever link is on the clipboard. Reading the clipboard needs the
 * browser's permission; when it's refused or unsupported, `onUnavailable`
 * lets the caller fall back to a focused input and a regular paste.
 */
export function useQuickSave({
  onText,
  onUnavailable,
  enabled = true,
}: {
  onText: (text: string) => void;
  onUnavailable: () => void;
  enabled?: boolean;
}) {
  const handlers = React.useRef({ onText, onUnavailable });
  React.useEffect(() => {
    handlers.current = { onText, onUnavailable };
  });

  React.useEffect(() => {
    if (!enabled) return;
    function onKeyDown(event: KeyboardEvent) {
      if (!isQuickSaveShortcut(event) || event.repeat || event.defaultPrevented) return;
      if (isEditable(event.target)) return;
      if (event.target instanceof Element && event.target.closest("[role='dialog']")) return;
      event.preventDefault();

      const read = navigator.clipboard?.readText?.bind(navigator.clipboard);
      if (!read) {
        handlers.current.onUnavailable();
        return;
      }
      read().then(
        (text) => handlers.current.onText(text),
        () => handlers.current.onUnavailable(),
      );
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
