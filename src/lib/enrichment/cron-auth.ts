import { createHash, timingSafeEqual } from "node:crypto";

import { getCronSecret } from "@/lib/env/server";

/** Secrets shorter than this are treated as unset. `openssl rand -hex 32` gives 64 characters. */
export const MIN_CRON_SECRET_LENGTH = 32;

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export type CronAuthResult = "ok" | "unauthorized" | "not_configured";

/**
 * Checks `Authorization: Bearer <CRON_SECRET>` in constant time. Comparing
 * SHA-256 digests keeps the comparison length-independent.
 */
export function verifyCronRequest(
  headers: Headers,
  secret: string | undefined = getCronSecret(),
): CronAuthResult {
  const expected = secret?.trim();
  if (!expected || expected.length < MIN_CRON_SECRET_LENGTH) return "not_configured";

  const header = headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  if (!match?.[1]) return "unauthorized";
  return timingSafeEqual(digest(match[1]), digest(expected)) ? "ok" : "unauthorized";
}
