import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction, type Socket } from "node:net";
import { pipeline, type Readable } from "node:stream";
import zlib from "node:zlib";

import { ALLOWED_PORTS } from "@/lib/capture/url";
import { isBlockedHostname } from "@/lib/net/addresses";

import { isPublicAddress } from "./ip-policy";

/**
 * SSRF-safe HTTP(S) GET for link previews.
 *
 * - Only http/https, no credentials, allowed ports, no private host names.
 * - DNS is resolved inside the socket's `lookup` hook, at connection time, for
 *   the first request and for every redirect. Every resolved address must be
 *   public, and the socket connects to exactly the address that was validated
 *   (no second resolution), which defeats DNS rebinding. The connected peer
 *   address is checked again once the socket is up.
 * - Bounded: total time, redirects, decompressed bytes. Bodies are only read
 *   for HTML; PDFs, images and other types return headers only.
 * - No cookies, no referrer, a generic User-Agent. Nothing from the response
 *   is ever executed.
 */

export const DEFAULT_USER_AGENT = "Mozilla/5.0 (compatible; StashLinkPreview/1.0)";

export type ResolvedAddress = { address: string; family: 4 | 6 };
/** Resolves a host name to every address it maps to. */
export type Resolver = (hostname: string) => Promise<ResolvedAddress[]>;
/** Decides whether the fetcher may connect to `address` for `hostname`. */
export type AddressPolicy = (address: string, hostname: string) => boolean;

export type SafeFetchOptions = {
  /** Total time budget for every hop and the body, in ms. */
  timeoutMs?: number;
  /** Per-hop connect and idle socket timeout, in ms. */
  socketTimeoutMs?: number;
  maxRedirects?: number;
  /** Maximum decompressed body size; longer bodies are truncated. */
  maxBodyBytes?: number;
  userAgent?: string;
  resolve?: Resolver;
  isAllowedAddress?: AddressPolicy;
  isAllowedHostname?: (hostname: string) => boolean;
  isAllowedPort?: (port: string, hostname: string) => boolean;
  signal?: AbortSignal;
};

export type SafeFetchResponse = {
  /** Final URL after redirects. */
  url: string;
  status: number;
  /** Lowercase MIME type without parameters, or "" when missing. */
  mime: string;
  charset: string | null;
  /** HTML body (decompressed, possibly truncated), or null when not read. */
  body: Buffer | null;
  truncated: boolean;
  redirects: string[];
  /** Peer address of the final response. */
  address: string | null;
  /** Retry-After in seconds, when the server sent one. */
  retryAfterSeconds: number | null;
  contentDisposition: string | null;
};

export type FetchFailureKind =
  "blocked" | "invalid_url" | "dns" | "timeout" | "network" | "tls" | "too_many_redirects";

export class SafeFetchError extends Error {
  constructor(
    readonly kind: FetchFailureKind,
    message: string,
    /** Worth retrying later. */
    readonly transient: boolean,
  ) {
    super(message);
    this.name = "SafeFetchError";
  }
}

const HTML_MIME = new Set(["text/html", "application/xhtml+xml"]);

const defaultResolver: Resolver = async (hostname) => {
  const results = await dnsLookup(hostname, { all: true, verbatim: true });
  return results.map((r) => ({ address: r.address, family: r.family === 6 ? 6 : 4 }));
};

type Config = Required<Omit<SafeFetchOptions, "signal">> & { signal?: AbortSignal };

function configure(options: SafeFetchOptions): Config {
  return {
    timeoutMs: options.timeoutMs ?? 10_000,
    socketTimeoutMs: options.socketTimeoutMs ?? 5_000,
    maxRedirects: options.maxRedirects ?? 5,
    maxBodyBytes: options.maxBodyBytes ?? 1_500_000,
    userAgent: options.userAgent ?? DEFAULT_USER_AGENT,
    resolve: options.resolve ?? defaultResolver,
    isAllowedAddress: options.isAllowedAddress ?? ((address) => isPublicAddress(address)),
    isAllowedHostname: options.isAllowedHostname ?? ((hostname) => !isBlockedHostname(hostname)),
    isAllowedPort: options.isAllowedPort ?? ((port) => ALLOWED_PORTS.has(port)),
    signal: options.signal,
  };
}

function bareHost(url: URL): string {
  return url.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();
}

/** Static checks that apply to the first URL and every redirect target. */
function validateTarget(href: string, config: Config): URL {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    throw new SafeFetchError("invalid_url", "Not a valid URL.", false);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SafeFetchError("blocked", `Scheme ${url.protocol} is not allowed.`, false);
  }
  if (url.username || url.password) {
    throw new SafeFetchError("blocked", "URLs with credentials are not fetched.", false);
  }
  const host = bareHost(url);
  if (!config.isAllowedPort(url.port, host)) {
    throw new SafeFetchError("blocked", `Port ${url.port} is not allowed.`, false);
  }
  if (isIP(host)) {
    if (!config.isAllowedAddress(host, host)) {
      throw new SafeFetchError("blocked", "The address is not on the public internet.", false);
    }
  } else if (!config.isAllowedHostname(host)) {
    throw new SafeFetchError("blocked", "The host is not on the public internet.", false);
  }
  return url;
}

const TRANSIENT_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ECONNABORTED",
  "EPIPE",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENETDOWN",
  "EAI_AGAIN",
  "UND_ERR_SOCKET",
]);

function classify(error: unknown): SafeFetchError {
  if (error instanceof SafeFetchError) return error;
  const err = error as NodeJS.ErrnoException & { name?: string };
  const code = err?.code ?? "";
  if (err?.name === "AbortError" || code === "ABORT_ERR") {
    return new SafeFetchError("timeout", "The site took too long to respond.", true);
  }
  if (code === "ENOTFOUND" || code === "ENODATA") {
    return new SafeFetchError("dns", "The site's domain does not resolve.", false);
  }
  if (code === "EAI_AGAIN") return new SafeFetchError("dns", "DNS lookup failed.", true);
  if (
    code.startsWith("CERT_") ||
    code.startsWith("ERR_TLS_") ||
    code.startsWith("ERR_SSL_") ||
    code.includes("SELF_SIGNED") ||
    code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
    code === "UNABLE_TO_GET_ISSUER_CERT_LOCALLY"
  ) {
    return new SafeFetchError("tls", "The site's certificate is not valid.", false);
  }
  if (TRANSIENT_CODES.has(code)) {
    return new SafeFetchError("network", `Network error (${code}).`, true);
  }
  if (code.startsWith("HPE_")) {
    return new SafeFetchError("network", "The site sent an invalid HTTP response.", false);
  }
  return new SafeFetchError("network", code ? `Network error (${code}).` : "Network error.", true);
}

type Hop = {
  url: URL;
  response: http.IncomingMessage;
  address: string | null;
};

function requestOnce(url: URL, config: Config, signal: AbortSignal): Promise<Hop> {
  return new Promise((resolve, reject) => {
    const hostname = bareHost(url);
    let connectedAddress: string | null = null;

    // Called by net.connect at connection time (never for IP literals, which
    // validateTarget already checked). Every address must be allowed, and only
    // validated addresses are handed back, so the socket connects to one of them.
    const lookup: LookupFunction = (host, lookupOptions, callback) => {
      config
        .resolve(host)
        .then((addresses) => {
          if (addresses.length === 0) {
            throw new SafeFetchError("dns", "The site's domain does not resolve.", false);
          }
          for (const { address } of addresses) {
            if (!config.isAllowedAddress(address, host)) {
              throw new SafeFetchError(
                "blocked",
                "The site resolves to an address that is not on the public internet.",
                false,
              );
            }
          }
          const family = lookupOptions.family;
          const usable =
            family === 4 || family === 6 ? addresses.filter((a) => a.family === family) : addresses;
          const first = usable[0];
          if (!first) throw new SafeFetchError("dns", "No usable address for the site.", false);
          if (lookupOptions.all) {
            callback(
              null,
              usable.map(({ address, family: f }) => ({ address, family: f })),
            );
          } else {
            callback(null, first.address, first.family);
          }
        })
        .catch((error: unknown) => {
          callback(classify(error) as unknown as NodeJS.ErrnoException, "", 4);
        });
    };

    const transport = url.protocol === "https:" ? https : http;
    const request = transport.request({
      protocol: url.protocol,
      hostname,
      port: url.port || undefined,
      path: `${url.pathname}${url.search}`,
      method: "GET",
      agent: false,
      lookup,
      signal,
      timeout: config.socketTimeoutMs,
      servername: isIP(hostname) ? undefined : hostname,
      headers: {
        "user-agent": config.userAgent,
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "accept-language": "en-US,en;q=0.8",
        "accept-encoding": "gzip, deflate, br",
        connection: "close",
      },
    });

    const checkPeer = (socket: Socket) => {
      const peer = socket.remoteAddress ?? null;
      if (!peer || !config.isAllowedAddress(peer, hostname)) {
        request.destroy(
          new SafeFetchError("blocked", "Connected to an address that is not allowed.", false),
        );
        return;
      }
      connectedAddress = peer;
    };

    request.on("socket", (socket: Socket) => {
      if (socket.remoteAddress) checkPeer(socket);
      else socket.once("connect", () => checkPeer(socket));
    });
    request.on("timeout", () => {
      request.destroy(new SafeFetchError("timeout", "The site took too long to respond.", true));
    });
    request.on("error", (error) => reject(classify(error)));
    request.on("response", (response) => {
      resolve({
        url,
        response,
        address: connectedAddress ?? response.socket?.remoteAddress ?? null,
      });
    });
    request.end();
  });
}

function parseContentType(header: string | undefined): { mime: string; charset: string | null } {
  if (!header) return { mime: "", charset: null };
  const [type = "", ...params] = header.split(";");
  let charset: string | null = null;
  for (const param of params) {
    const [key, value] = param.split("=");
    if (key?.trim().toLowerCase() === "charset" && value) {
      charset = value.trim().replace(/^"|"$/g, "").toLowerCase() || null;
    }
  }
  return { mime: type.trim().toLowerCase(), charset };
}

function parseRetryAfter(header: string | undefined): number | null {
  if (!header) return null;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds);
  const date = Date.parse(header);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.round((date - Date.now()) / 1000));
}

async function readBody(
  response: http.IncomingMessage,
  maxBytes: number,
): Promise<{ body: Buffer; truncated: boolean } | null> {
  const encoding = String(response.headers["content-encoding"] ?? "identity")
    .trim()
    .toLowerCase();
  const decoder =
    encoding === "gzip" || encoding === "x-gzip"
      ? zlib.createGunzip()
      : encoding === "deflate"
        ? zlib.createUnzip()
        : encoding === "br"
          ? zlib.createBrotliDecompress()
          : null;
  if (!decoder && encoding !== "identity" && encoding !== "") {
    response.destroy();
    return null;
  }
  // pipeline(), unlike pipe(), destroys the decoder when the response is cut off (by the
  // timeout), so a stalled compressed body ends the loop below instead of hanging it.
  const stream: Readable = decoder ? pipeline(response, decoder, () => {}) : response;

  const chunks: Buffer[] = [];
  let total = 0;
  let truncated = false;
  try {
    for await (const chunk of stream) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
      const room = maxBytes - total;
      if (buffer.length >= room) {
        chunks.push(buffer.subarray(0, room));
        total += room;
        truncated = buffer.length > room;
        break;
      }
      chunks.push(buffer);
      total += buffer.length;
    }
  } catch (error) {
    // A corrupt compressed stream after some HTML still gives us a usable head.
    if (total === 0) throw classify(error);
    truncated = true;
  } finally {
    stream.destroy();
    response.destroy();
  }
  if (total >= maxBytes) truncated = true;
  return { body: Buffer.concat(chunks), truncated };
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function safeFetch(
  input: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResponse> {
  const config = configure(options);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  const onAbort = () => controller.abort();
  config.signal?.addEventListener("abort", onAbort, { once: true });
  if (config.signal?.aborted) controller.abort();

  try {
    let target = validateTarget(input, config);
    const redirects: string[] = [];

    for (let hop = 0; ; hop++) {
      const { url, response, address } = await requestOnce(target, config, controller.signal);
      const status = response.statusCode ?? 0;
      const location = response.headers.location;

      if (REDIRECT_STATUSES.has(status) && location) {
        response.destroy();
        if (hop >= config.maxRedirects) {
          throw new SafeFetchError("too_many_redirects", "Too many redirects.", false);
        }
        let next: URL;
        try {
          next = new URL(location, url);
        } catch {
          throw new SafeFetchError("invalid_url", "The site redirected to an invalid URL.", false);
        }
        target = validateTarget(next.href, config);
        redirects.push(target.href);
        continue;
      }

      const { mime, charset } = parseContentType(response.headers["content-type"]);
      const readable = mime === "" || HTML_MIME.has(mime);
      const read = readable ? await readBody(response, config.maxBodyBytes) : null;
      if (!readable) response.destroy();

      const disposition = response.headers["content-disposition"];
      return {
        url: url.href,
        status,
        mime,
        charset,
        body: read?.body ?? null,
        truncated: read?.truncated ?? false,
        redirects,
        address,
        retryAfterSeconds: parseRetryAfter(
          Array.isArray(response.headers["retry-after"])
            ? response.headers["retry-after"][0]
            : response.headers["retry-after"],
        ),
        contentDisposition: typeof disposition === "string" ? disposition : null,
      };
    }
  } catch (error) {
    throw controller.signal.aborted &&
      !(error instanceof SafeFetchError && error.kind === "blocked")
      ? new SafeFetchError("timeout", "The site took too long to respond.", true)
      : classify(error);
  } finally {
    clearTimeout(timer);
    config.signal?.removeEventListener("abort", onAbort);
  }
}
