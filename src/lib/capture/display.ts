import type { ContentType, ResourceCard } from "./types";

/**
 * How a card reads before (or without) metadata: the link itself, made
 * readable. "https://www.example.com/blog/post/" becomes "example.com/blog/post".
 */
export function linkLabel(url: string, max = 90): string {
  let label: string;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    let path = parsed.pathname.replace(/\/+$/, "");
    try {
      path = decodeURIComponent(path);
    } catch {
      // Keep the encoded path if it isn't valid UTF-8.
    }
    label = `${host}${parsed.port ? `:${parsed.port}` : ""}${path}`;
  } catch {
    label = url;
  }
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

export function displayTitle(card: Pick<ResourceCard, "title" | "url">): string {
  return card.title ?? linkLabel(card.url);
}

/** The publisher's name when we know it, otherwise the bare domain. */
export function sourceLabel(card: Pick<ResourceCard, "siteName" | "domain">): string {
  return card.siteName ?? card.domain;
}

const TIMED_VERBS: Partial<Record<ContentType, string>> = {
  video: "watch",
  podcast: "listen",
  course: "",
};

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** "8 min read", "12 min watch", "3 h" (courses), or null. */
export function durationLabel(card: Pick<ResourceCard, "estimatedMinutes" | "contentType">) {
  const minutes = card.estimatedMinutes;
  if (!minutes || minutes < 1) return null;
  const verb = card.contentType in TIMED_VERBS ? TIMED_VERBS[card.contentType] : "read";
  return verb ? `${formatMinutes(minutes)} ${verb}` : formatMinutes(minutes);
}
