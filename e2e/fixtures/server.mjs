// Fixture site for the capture E2E tests: the enrichment worker fetches these
// pages instead of the internet. Run with `node e2e/fixtures/server.mjs`.
//
// The app reaches it as http://fixtures.test:8080 (ENRICHMENT_TEST_HOSTS maps
// that name to 127.0.0.1 for the server-side fetcher; Chromium gets a
// --host-resolver-rules flag so card images load too).
//
//   /<run>/article  rich Open Graph article with a cover image
//   /<run>/members  sign-in wall (200 with a login form)
//   /<run>/gone     404
//   /static/*       images
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.FIXTURE_PORT ?? 8080);

const PAGES = { article: "article.html", members: "members.html" };
const TYPES = { ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

const server = createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", "http://fixtures.test").pathname;
  try {
    if (path === "/health") {
      res.writeHead(200, { "content-type": "text/plain" }).end("ok");
      return;
    }
    const asset = /^\/static\/([a-z0-9-]+\.(svg|png|ico))$/.exec(path);
    if (asset?.[1]) {
      const body = await readFile(join(root, "static", asset[1]));
      res.writeHead(200, { "content-type": TYPES[`.${asset[2]}`], "cache-control": "max-age=60" });
      res.end(body);
      return;
    }
    if (path === "/favicon.ico") {
      const body = await readFile(join(root, "static", "favicon.svg"));
      res.writeHead(200, { "content-type": "image/svg+xml" }).end(body);
      return;
    }
    const page = /^\/[a-z0-9-]+\/([a-z]+)$/.exec(path)?.[1];
    const file = page ? PAGES[page] : undefined;
    if (file) {
      const body = await readFile(join(root, "pages", file));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(body);
      return;
    }
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    res.end("<!doctype html><title>Not found</title><h1>Not found</h1>");
  } catch {
    res.writeHead(500, { "content-type": "text/plain" }).end("fixture error");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`fixture site on http://127.0.0.1:${port} (as fixtures.test:${port})`);
});
