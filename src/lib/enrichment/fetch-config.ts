import { lookup } from "node:dns/promises";

import { ALLOWED_PORTS } from "@/lib/capture/url";
import { getEnrichmentTestHosts } from "@/lib/env/server";

import { isPublicAddress } from "./ip-policy";
import { safeFetch, type SafeFetchOptions } from "./safe-fetch";
import type { Fetcher } from "./worker";

/**
 * Test-only escape hatch for the E2E fixture server. ENRICHMENT_TEST_HOSTS is a
 * comma-separated list of `name.test:port` entries. Each listed name resolves to
 * 127.0.0.1 and may be fetched on exactly that port; nothing else changes.
 *
 * Guard rails: only reserved `.test` names (RFC 6761, never resolvable on the
 * internet) are accepted, and the env module ignores the variable on Vercel.
 */
export function parseTestHosts(value: string | undefined) {
  const hosts = new Map<string, string>();
  if (!value) return hosts;
  for (const entry of value.split(",")) {
    const match = /^([a-z0-9-]+(\.[a-z0-9-]+)*\.test):(\d{2,5})$/i.exec(entry.trim());
    if (match?.[1] && match[3]) hosts.set(match[1].toLowerCase(), match[3]);
  }
  return hosts;
}

let warned = false;

export function enrichmentFetchOptions(
  testHostsValue: string | undefined = getEnrichmentTestHosts(),
): SafeFetchOptions {
  const testHosts = parseTestHosts(testHostsValue);
  if (testHosts.size === 0) return {};

  if (!warned) {
    warned = true;
    console.warn(
      `ENRICHMENT_TEST_HOSTS is set: ${[...testHosts.keys()].join(", ")} resolve to 127.0.0.1. Never set this in production.`,
    );
  }

  return {
    resolve: async (hostname) => {
      if (testHosts.has(hostname)) return [{ address: "127.0.0.1", family: 4 }];
      const results = await lookup(hostname, { all: true, verbatim: true });
      return results.map((r) => ({ address: r.address, family: r.family === 6 ? 6 : 4 }));
    },
    isAllowedAddress: (address, hostname) =>
      (testHosts.has(hostname) && address === "127.0.0.1") || isPublicAddress(address),
    isAllowedPort: (port, hostname) => testHosts.get(hostname) === port || ALLOWED_PORTS.has(port),
  };
}

export function createEnrichmentFetcher(
  testHostsValue: string | undefined = getEnrichmentTestHosts(),
): Fetcher {
  const options = enrichmentFetchOptions(testHostsValue);
  return (url) => safeFetch(url, options);
}
