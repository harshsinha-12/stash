// @vitest-environment node
import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  captureLinks,
  getResourceCards,
  requestEnrichmentRetry,
  updateResourceMetadata,
} from "@/lib/capture/service";

import type { Database } from "../../../supabase/types/database.types";
import { createEnrichmentFetcher } from "./fetch-config";
import { createSupabaseEnrichmentStore } from "./supabase-store";
import { runEnrichmentBatch } from "./worker";

/**
 * End-to-end pipeline against a LOCAL Supabase stack: capture as a real user
 * (RLS on), run the worker with the service role and the SSRF-safe fetcher
 * against a fixture server, then read the cards back as the user.
 *
 * Opt-in: SUPABASE_INTEGRATION_TESTS=1 with NEXT_PUBLIC_SUPABASE_URL,
 * NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY taken from
 * `npx supabase status -o env`. It refuses any non-loopback URL so it can never
 * write to a hosted project.
 */

// Test-only switches and local stack keys, not app configuration: the validated env module would
// throw whenever they are unset, and this test is skipped by default.
// eslint-disable-next-line no-restricted-syntax
const env = process.env;
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const isLoopback = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(supabaseUrl);
const enabled = env.SUPABASE_INTEGRATION_TESTS === "1";

if (enabled && !isLoopback) {
  throw new Error(
    "SUPABASE_INTEGRATION_TESTS only runs against a local Supabase stack (http://127.0.0.1:<port>).",
  );
}

const FIXTURE_PORT = 8080;
const FIXTURE_HOST = `fixtures.test:${FIXTURE_PORT}`;
const base = `http://${FIXTURE_HOST}`;

const article = `<!doctype html><html><head>
<title>Fallback title</title>
<meta property="og:title" content="Designing calm software">
<meta property="og:description" content="Notes on building tools that stay out of the way.">
<meta property="og:image" content="/cover.png">
<meta property="og:site_name" content="Field Notes">
<meta property="og:type" content="article">
</head><body><article>${"word ".repeat(700)}</article></body></html>`;

const edited = `<!doctype html><html><head>
<meta property="og:title" content="Title from the page">
<meta property="og:description" content="Description from the page">
</head><body></body></html>`;

describe.skipIf(!enabled)("capture → enrichment pipeline (local Supabase)", () => {
  let server: Server;
  let admin: SupabaseClient<Database>;
  let user: SupabaseClient<Database>;
  let userId = "";

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === "/article") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(article);
      } else if (req.url === "/edited") {
        res.writeHead(200, { "content-type": "text/html" }).end(edited);
      } else {
        res.writeHead(404, { "content-type": "text/html" }).end("<title>Not found</title>");
      }
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(FIXTURE_PORT, "127.0.0.1", resolve);
    });

    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    admin = createClient<Database>(supabaseUrl, env.SUPABASE_SERVICE_ROLE_KEY ?? "", options);
    user = createClient<Database>(supabaseUrl, env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", options);

    const email = `pipeline-${randomUUID()}@example.test`;
    const password = randomUUID();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw created.error;
    userId = created.data.user.id;
    const signedIn = await user.auth.signInWithPassword({ email, password });
    if (signedIn.error) throw signedIn.error;
  });

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
    await new Promise<void>((resolve) => server?.close(() => resolve()));
  });

  it("captures URL-only cards, enriches them and keeps manual edits", async () => {
    const outcome = await captureLinks(user, `${base}/article\n${base}/edited\n${base}/missing`);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(
      outcome.items.map((item) => [item.normalizedUrl, item.metadataStatus, item.title]),
    ).toEqual([
      [`${base}/article`, "pending", null],
      [`${base}/edited`, "pending", null],
      [`${base}/missing`, "pending", null],
    ]);
    expect(outcome.jobIds).toHaveLength(3);

    const editedId = outcome.items[1]!.id;
    const edit = await updateResourceMetadata(user, editedId, { title: "My title" });
    expect(edit.ok).toBe(true);

    const again = await captureLinks(user, `${base}/article`);
    expect(again.ok && again.items[0]?.isNew === false && again.jobIds.length === 0).toBe(true);

    const summary = await runEnrichmentBatch(
      {
        store: createSupabaseEnrichmentStore(admin),
        fetcher: createEnrichmentFetcher(FIXTURE_HOST),
      },
      { onlyJobIds: outcome.jobIds },
    );
    expect(summary).toMatchObject({ claimed: 3, succeeded: 2, failed: 1, retrying: 0, lost: 0 });

    const cards = await getResourceCards(
      user,
      outcome.items.map((item) => item.id),
    );
    const byUrl = new Map(cards.map((card) => [card.normalizedUrl, card]));

    expect(byUrl.get(`${base}/article`)).toMatchObject({
      title: "Designing calm software",
      siteName: "Field Notes",
      thumbnailUrl: `${base}/cover.png`,
      contentType: "article",
      estimatedMinutes: 3,
      metadataStatus: "ready",
    });
    expect(byUrl.get(`${base}/edited`)).toMatchObject({
      title: "My title",
      description: "Description from the page",
    });
    expect(byUrl.get(`${base}/missing`)).toMatchObject({ title: null, metadataStatus: "failed" });

    const { data: provenance } = await user
      .from("resources")
      .select("metadata_provenance")
      .eq("id", editedId)
      .single();
    expect(provenance?.metadata_provenance).toMatchObject({ title: "manual", description: "og" });

    const retry = await requestEnrichmentRetry(user, outcome.items[2]!.id);
    expect(retry.ok).toBe(true);
    const [retried] = await getResourceCards(user, [outcome.items[2]!.id]);
    expect(retried?.metadataStatus).toBe("pending");
  });
});
