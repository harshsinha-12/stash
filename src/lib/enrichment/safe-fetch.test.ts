// @vitest-environment node
import http from "node:http";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { isPublicAddress } from "./ip-policy";
import {
  DEFAULT_USER_AGENT,
  safeFetch,
  SafeFetchError,
  type Resolver,
  type SafeFetchOptions,
} from "./safe-fetch";

type Hit = { path: string; headers: http.IncomingHttpHeaders };

let server: http.Server;
let port: number;
const hits: Hit[] = [];

const BIG_HTML = `<html><head><title>Big</title></head><body>${"x".repeat(3_000_000)}</body></html>`;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hits.push({ path: req.url ?? "", headers: req.headers });
    const url = new URL(req.url ?? "/", "http://localhost");
    switch (url.pathname) {
      case "/page":
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end("<html><head><title>Hello</title></head><body>ok</body></html>");
        return;
      case "/redirect":
        res.writeHead(302, { location: url.searchParams.get("to") ?? "/page" });
        res.end();
        return;
      case "/loop":
        res.writeHead(301, { location: "/loop" });
        res.end();
        return;
      case "/big":
        res.writeHead(200, { "content-type": "text/html" });
        res.end(BIG_HTML);
        return;
      case "/bomb": {
        res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
        res.end(zlib.gzipSync(Buffer.alloc(50_000_000, 0x61)));
        return;
      }
      case "/stall":
        return; // never sends headers
      case "/hang":
        res.writeHead(200, { "content-type": "text/html" });
        res.write("<html><head>");
        return; // never ends
      case "/hang-gzip": {
        res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
        const gzip = zlib.createGzip();
        gzip.pipe(res);
        gzip.write("<html><head><title>Partial</title>");
        gzip.flush();
        return; // never ends
      }
      case "/pdf":
        res.writeHead(200, {
          "content-type": "application/pdf",
          "content-disposition": 'inline; filename="paper.pdf"',
        });
        res.end(Buffer.alloc(200_000));
        return;
      case "/limited":
        res.writeHead(429, { "content-type": "text/html", "retry-after": "120" });
        res.end("<html><title>Slow down</title></html>");
        return;
      default:
        res.writeHead(404, { "content-type": "text/html" });
        res.end("<html><title>Not found</title></html>");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  hits.length = 0;
});

/** Names the tests use, all served by the local server or deliberately private. */
function resolverFor(map: Record<string, string[]>, calls: string[] = []): Resolver {
  return async (hostname) => {
    calls.push(hostname);
    const addresses = map[hostname];
    if (!addresses) throw Object.assign(new Error("not found"), { code: "ENOTFOUND" });
    return addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  };
}

/**
 * Loopback stands in for "a public server" here; everything else uses the
 * production policy, so private, link-local and metadata addresses stay blocked.
 */
function options(map: Record<string, string[]>, calls: string[] = []): SafeFetchOptions {
  return {
    resolve: resolverFor(map, calls),
    isAllowedAddress: (address) => address === "127.0.0.1" || isPublicAddress(address),
    isAllowedPort: (p) => p === String(port) || p === "",
    timeoutMs: 2_000,
  };
}

async function expectBlocked(promise: Promise<unknown>, kind = "blocked") {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(SafeFetchError);
  expect((error as SafeFetchError).kind).toBe(kind);
  return error as SafeFetchError;
}

describe("safeFetch", () => {
  it("fetches HTML through a validated address and keeps the Host header", async () => {
    const response = await safeFetch(
      `http://site.test:${port}/page`,
      options({ "site.test": ["127.0.0.1"] }),
    );
    expect(response.status).toBe(200);
    expect(response.mime).toBe("text/html");
    expect(response.charset).toBe("utf-8");
    expect(response.body?.toString()).toContain("<title>Hello</title>");
    expect(response.address).toBe("127.0.0.1");
    expect(hits[0]?.headers.host).toBe(`site.test:${port}`);
  });

  it("identifies itself generically and sends no cookies or referrer", async () => {
    await safeFetch(`http://site.test:${port}/page`, options({ "site.test": ["127.0.0.1"] }));
    const headers = hits[0]?.headers ?? {};
    expect(headers["user-agent"]).toBe(DEFAULT_USER_AGENT);
    expect(headers.cookie).toBeUndefined();
    expect(headers.referer).toBeUndefined();
  });

  it("blocks a host that resolves to a private address", async () => {
    await expectBlocked(
      safeFetch(`http://evil.test:${port}/page`, options({ "evil.test": ["10.0.0.5"] })),
    );
    expect(hits).toHaveLength(0);
  });

  it("blocks a host when any resolved address is private", async () => {
    await expectBlocked(
      safeFetch(
        `http://mixed.test:${port}/page`,
        options({ "mixed.test": ["127.0.0.1", "192.168.1.20"] }),
      ),
    );
    expect(hits).toHaveLength(0);
  });

  it.each([
    ["IPv6 loopback", "::1"],
    ["IPv4-mapped IPv6", "::ffff:7f00:1"],
    ["unique local IPv6", "fd00:ec2::254"],
    ["link-local metadata", "169.254.169.254"],
    ["CGNAT", "100.100.100.200"],
  ])("blocks a host resolving to %s", async (_label, address) => {
    await expectBlocked(
      safeFetch(`http://evil.test:${port}/page`, options({ "evil.test": [address] })),
    );
  });

  it("blocks redirects to private IP literals (cloud metadata)", async () => {
    const error = await expectBlocked(
      safeFetch(
        `http://site.test:${port}/redirect?to=${encodeURIComponent("http://169.254.169.254/latest/meta-data/")}`,
        options({ "site.test": ["127.0.0.1"] }),
      ),
    );
    expect(error.transient).toBe(false);
    expect(hits.map((hit) => hit.path)).toEqual([
      "/redirect?to=http%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data%2F",
    ]);
  });

  it("blocks redirects to host names that resolve privately", async () => {
    await expectBlocked(
      safeFetch(
        `http://site.test:${port}/redirect?to=${encodeURIComponent(`http://internal.test:${port}/page`)}`,
        options({ "site.test": ["127.0.0.1"], "internal.test": ["10.1.1.1"] }),
      ),
    );
    expect(hits).toHaveLength(1);
  });

  it("blocks redirects to private host names and other schemes", async () => {
    for (const to of [
      `http://localhost:${port}/page`,
      "http://metadata.google.internal/computeMetadata/v1/",
      "file:///etc/passwd",
      `http://user:pass@site.test:${port}/page`,
      "http://site.test:6379/",
      "http://[::1]/",
    ]) {
      await expectBlocked(
        safeFetch(
          `http://site.test:${port}/redirect?to=${encodeURIComponent(to)}`,
          options({ "site.test": ["127.0.0.1"] }),
        ),
      );
    }
  });

  it("defeats DNS rebinding: one resolution per connection, and it connects to that address", async () => {
    const calls: string[] = [];
    let n = 0;
    const rebinding: SafeFetchOptions = {
      ...options({}),
      resolve: async (hostname) => {
        calls.push(hostname);
        n += 1;
        // First answer is the "public" server; any later answer is private.
        return [{ address: n === 1 ? "127.0.0.1" : "10.0.0.1", family: 4 }];
      },
    };
    const response = await safeFetch(`http://rebind.test:${port}/page`, rebinding);
    expect(response.status).toBe(200);
    expect(response.address).toBe("127.0.0.1");
    expect(calls).toEqual(["rebind.test"]);
  });

  it("re-resolves and re-validates on every redirect, so a rebind between hops is blocked", async () => {
    const calls: string[] = [];
    let n = 0;
    const rebinding: SafeFetchOptions = {
      ...options({}),
      resolve: async (hostname) => {
        calls.push(hostname);
        n += 1;
        return [{ address: n === 1 ? "127.0.0.1" : "10.0.0.1", family: 4 }];
      },
    };
    await expectBlocked(safeFetch(`http://rebind.test:${port}/redirect?to=/page`, rebinding));
    expect(calls).toEqual(["rebind.test", "rebind.test"]);
    expect(hits.map((hit) => hit.path)).toEqual(["/redirect?to=/page"]);
  });

  it("follows a bounded number of redirects", async () => {
    const response = await safeFetch(
      `http://site.test:${port}/redirect?to=/page`,
      options({ "site.test": ["127.0.0.1"] }),
    );
    expect(response.url).toBe(`http://site.test:${port}/page`);
    expect(response.redirects).toEqual([`http://site.test:${port}/page`]);

    const error = await expectBlocked(
      safeFetch(`http://site.test:${port}/loop`, {
        ...options({ "site.test": ["127.0.0.1"] }),
        maxRedirects: 3,
      }),
      "too_many_redirects",
    );
    expect(error.transient).toBe(false);
    expect(hits.filter((hit) => hit.path === "/loop")).toHaveLength(4);
  });

  it("caps the body size", async () => {
    const response = await safeFetch(`http://site.test:${port}/big`, {
      ...options({ "site.test": ["127.0.0.1"] }),
      maxBodyBytes: 100_000,
    });
    expect(response.body?.length).toBe(100_000);
    expect(response.truncated).toBe(true);
    expect(response.body?.toString()).toContain("<title>Big</title>");
  });

  it("stops decompressing at the size cap (gzip bomb)", async () => {
    const started = Date.now();
    const response = await safeFetch(`http://site.test:${port}/bomb`, {
      ...options({ "site.test": ["127.0.0.1"] }),
      maxBodyBytes: 200_000,
    });
    expect(response.body?.length).toBe(200_000);
    expect(response.truncated).toBe(true);
    expect(Date.now() - started).toBeLessThan(1_500);
  });

  it("gives up after the time budget", async () => {
    const error = await expectBlocked(
      safeFetch(`http://site.test:${port}/stall`, {
        ...options({ "site.test": ["127.0.0.1"] }),
        timeoutMs: 300,
      }),
      "timeout",
    );
    expect(error.transient).toBe(true);
  });

  it("keeps a partial head when the body stalls past the time budget", async () => {
    const response = await safeFetch(`http://site.test:${port}/hang`, {
      ...options({ "site.test": ["127.0.0.1"] }),
      timeoutMs: 300,
    });
    expect(response.truncated).toBe(true);
    expect(response.body?.toString()).toBe("<html><head>");
  });

  it("keeps a partial head when a compressed body stalls past the time budget", async () => {
    const response = await safeFetch(`http://site.test:${port}/hang-gzip`, {
      ...options({ "site.test": ["127.0.0.1"] }),
      timeoutMs: 300,
    });
    expect(response.truncated).toBe(true);
    expect(response.body?.toString()).toBe("<html><head><title>Partial</title>");
  }, 5_000);

  it("does not download non-HTML bodies", async () => {
    const response = await safeFetch(
      `http://site.test:${port}/pdf`,
      options({ "site.test": ["127.0.0.1"] }),
    );
    expect(response.mime).toBe("application/pdf");
    expect(response.body).toBeNull();
    expect(response.contentDisposition).toContain("paper.pdf");
  });

  it("reports status and Retry-After without throwing", async () => {
    const response = await safeFetch(
      `http://site.test:${port}/limited`,
      options({ "site.test": ["127.0.0.1"] }),
    );
    expect(response.status).toBe(429);
    expect(response.retryAfterSeconds).toBe(120);
  });

  it("treats unknown domains as a permanent DNS failure", async () => {
    const error = await expectBlocked(
      safeFetch(`http://missing.test:${port}/page`, options({})),
      "dns",
    );
    expect(error.transient).toBe(false);
  });

  it("uses the production policy by default: loopback, private and odd ports are blocked", async () => {
    await expectBlocked(safeFetch(`http://127.0.0.1:${port}/page`));
    await expectBlocked(safeFetch("http://127.0.0.1/page"));
    await expectBlocked(safeFetch("http://[::1]/"));
    await expectBlocked(safeFetch("http://localhost/"));
    await expectBlocked(safeFetch("ftp://example.com/"));
    await expectBlocked(safeFetch("http://user:pw@example.com/"));
    await expectBlocked(safeFetch("http://example.com:25/"));
    expect(hits).toHaveLength(0);
  });
});

describe("isPublicAddress", () => {
  it.each([
    "8.8.8.8",
    "1.1.1.1",
    "93.184.215.14",
    "2606:4700:4700::1111",
    "2a00:1450:4001:82a::200e",
  ])("%s is public", (address) => expect(isPublicAddress(address)).toBe(true));

  it.each([
    "0.0.0.0",
    "127.0.0.1",
    "127.255.255.254",
    "10.0.0.1",
    "172.16.5.4",
    "192.168.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "192.0.0.192",
    "198.18.1.1",
    "203.0.113.9",
    "224.0.0.251",
    "239.255.255.250",
    "255.255.255.255",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:8.8.8.8",
    "::127.0.0.1",
    "64:ff9b::a00:1",
    "fc00::1",
    "fd00:ec2::254",
    "fe80::1",
    "fe80::1%lo0",
    "ff02::1",
    "2001:db8::1",
    "2001::1",
    "2002:7f00:1::",
    "3fff::1",
    "not-an-ip",
    "",
  ])("%s is not public", (address) => expect(isPublicAddress(address)).toBe(false));
});
